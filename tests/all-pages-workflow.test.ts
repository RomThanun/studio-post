import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { encryptToken } from '@/lib/security/crypto';
import { signSessionToken, verifySessionToken } from '@/lib/security/auth';
import { verifyEdgeSessionCookie } from '@/lib/security/edge-session';
import { connectFacebookTokenSchema } from '@/lib/security/validation';
import {
  buildFacebookOAuthUrl,
  inspectDirectFacebookToken,
} from '@/backend/services/meta-graph';
import {
  authenticateLocalUser,
  createLocalAuthUser,
  createPostWithTargets,
  createRuleForUser,
  deleteMetaConnectionsForUser,
  deleteRuleForUser,
  disconnectPageForUser,
  listRulesForUser,
  listUserMetaConnections,
  listUserPages,
  listUserPosts,
  resetMemoryDbForTests,
  updatePageSettingsForUser,
  updatePostFields,
  updateRuleForUser,
  upsertMetaConnection,
  upsertUserPage,
} from '@/backend/db/repository';
import { executePostPublish } from '@/backend/services/publisher';
import { processIncomingCommentEvent } from '@/backend/services/comment-processor';
import { toPublicMetaConnection, toPublicPage } from '@/backend/db/types';
import { POST as cronPublishPost } from '@/app/api/cron/publish-scheduled/route';
import { GET as googleOAuthStart } from '@/app/api/auth/google/route';

describe('Real Auth, Tenant Isolation & All-Pages Backend Workflows', () => {
  beforeEach(() => {
    resetMemoryDbForTests();
  });

  it('starts with ZERO mock/hardcoded users or pages and enforces real scrypt auth + signed cookies', async () => {
    const reg = await createLocalAuthUser({
      name: 'Dara Chan',
      email: 'dara@business.kh',
      password: 'SuperSecurePassword123!',
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    // Duplicate email rejected
    const dup = await createLocalAuthUser({
      name: 'Dara Dup',
      email: 'dara@business.kh',
      password: 'AnotherPassword123!',
    });
    expect(dup.ok).toBe(false);

    // Wrong password rejected; correct password succeeds
    expect(
      await authenticateLocalUser({ email: 'dara@business.kh', password: 'wrong' })
    ).toBeNull();
    const authed = await authenticateLocalUser({
      email: 'dara@business.kh',
      password: 'SuperSecurePassword123!',
    });
    expect(authed?.id).toBe(reg.user.id);

    // Newly registered user has 0 mock pages and 0 mock posts
    expect(await listUserPages(reg.user.id)).toHaveLength(0);
    expect(await listUserPosts(reg.user.id)).toHaveLength(0);

    // Signed session cookie verifies identically in Node runtime AND Edge middleware runtime
    const token = signSessionToken({
      sub: reg.user.id,
      email: reg.user.email,
      name: reg.user.name,
      role: reg.user.role,
      scope: 'web',
    });
    const nodeClaims = verifySessionToken(token);
    const edgeValid = await verifyEdgeSessionCookie(token);
    expect(nodeClaims?.sub).toBe(reg.user.id);
    expect(edgeValid).toBe(true);
    expect(await verifyEdgeSessionCookie(`${token}tampered`)).toBe(false);
  });

  it('enforces strict tenant isolation (User A vs User B) and strips encrypted tokens from public DTOs', async () => {
    const userA = await createLocalAuthUser({
      name: 'User A',
      email: 'a@test.kh',
      password: 'PasswordA123!',
    });
    const userB = await createLocalAuthUser({
      name: 'User B',
      email: 'b@test.kh',
      password: 'PasswordB123!',
    });
    if (!userA.ok || !userB.ok) throw new Error('Expected users to be created');

    // User A connects a Facebook account + Page with AES-256-GCM encrypted tokens
    const encUser = encryptToken('real_fb_long_lived_user_token_A', { aad: userA.user.id });
    const conn = await upsertMetaConnection({
      user_id: userA.user.id,
      fb_user_id: 'fb_user_1001',
      fb_user_name: 'User A Facebook',
      access_token_enc: encUser.ciphertext,
      token_iv: encUser.iv,
      token_tag: encUser.tag,
      scopes_json: ['pages_show_list', 'pages_manage_posts'],
      expires_at: new Date(Date.now() + 50 * 86_400_000).toISOString(),
    });

    const pageId = crypto.randomUUID();
    const encPage = encryptToken('real_fb_page_token_A', { aad: pageId });
    const pageA = await upsertUserPage({
      id: pageId,
      user_id: userA.user.id,
      page_id: '9988776655',
      name: 'Shop A Phnom Penh',
      category: 'Retail',
      page_token_enc: encPage.ciphertext,
      token_iv: encPage.iv,
      token_tag: encPage.tag,
      status: 'connected',
    });

    // Public DTOs never expose encrypted tokens, IVs, or auth tags
    const pubPage = toPublicPage(pageA);
    const pubConn = toPublicMetaConnection(conn);
    expect('page_token_enc' in pubPage).toBe(false);
    expect('token_iv' in pubPage).toBe(false);
    expect('access_token_enc' in pubConn).toBe(false);

    // User B cannot see User A's pages, create posts on User A's page, or disconnect User A's page
    expect(await listUserPages(userB.user.id)).toHaveLength(0);
    expect(await disconnectPageForUser(userB.user.id, pageA.id)).toBe(false);
    await expect(
      createPostWithTargets({
        userId: userB.user.id,
        postType: 'text',
        caption: 'IDOR attempt',
        firstComment: null,
        mediaIds: [],
        targetPageIds: [pageA.id],
        scheduledAt: null,
        status: 'draft',
      })
    ).rejects.toThrow('FORBIDDEN_PAGE_OWNERSHIP');

    // User A updates anti-spam settings and disconnects Facebook account cleanly
    const updatedSettings = await updatePageSettingsForUser(userA.user.id, pageA.id, {
      banned_words_json: ['casino', 'spam'],
      max_replies_per_hour: 30,
    });
    expect(updatedSettings?.max_replies_per_hour).toBe(30);

    const discRes = await deleteMetaConnectionsForUser(userA.user.id);
    expect(discRes.deletedConnections).toBe(1);
    expect(discRes.disconnectedPages).toBe(1);
    expect(await listUserMetaConnections(userA.user.id)).toHaveLength(0);
    const wipedPage = (await listUserPages(userA.user.id))[0];
    expect(wipedPage?.status).toBe('disconnected');
    expect(wipedPage?.page_token_enc).toBeNull();
  });

  it('handles Composer/Scheduled DB persistence, real Meta-config error reporting, and Auto-Reply Sandbox', async () => {
    const reg = await createLocalAuthUser({
      name: 'Owner Test',
      email: 'owner@shop.kh',
      password: 'PasswordOwner123!',
    });
    if (!reg.ok) throw new Error('Failed to create test owner');

    const pageId = crypto.randomUUID();
    const encPage = encryptToken('fb_page_access_token_xyz', { aad: pageId });
    const page = await upsertUserPage({
      id: pageId,
      user_id: reg.user.id,
      page_id: '1049201920999',
      name: 'Angkor Coffee KH',
      category: 'Coffee Shop',
      page_token_enc: encPage.ciphertext,
      token_iv: encPage.iv,
      token_tag: encPage.tag,
      status: 'connected',
    });

    // When Meta Graph API rejects a token, publish records the real Meta error (NEVER fakes a Meta post ID!)
    const draft = await createPostWithTargets({
      userId: reg.user.id,
      postType: 'text',
      caption: 'សួស្តីអតិថិជន!',
      firstComment: 'Comment price below',
      linkUrl: 'https://studiopost.app/deal',
      mediaIds: [],
      targetPageIds: [page.id],
      scheduledAt: null,
      status: 'draft',
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            message: 'Invalid OAuth access token - Cannot parse access token',
            type: 'OAuthException',
            code: 190,
          },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    );
    try {
      const pubResult = await executePostPublish({
        userId: reg.user.id,
        postId: draft.id,
        retryFailedOnly: false,
      });
      expect(pubResult.publishedCount).toBe(0);
      expect(pubResult.failedCount).toBe(1);
      expect(pubResult.outcomes[0]?.errorMessage).toContain('Invalid OAuth access token');
      // Code 190 also cleanly marks the Page status as expired so UI prompts reconnect
      expect((await listUserPages(reg.user.id))[0]?.status).toBe('expired');
    } finally {
      fetchSpy.mockRestore();
    }

    // Reconnect page cleanly before testing Auto-Reply Sandbox
    await upsertUserPage({
      id: pageId,
      user_id: reg.user.id,
      page_id: '1049201920999',
      name: 'Angkor Coffee KH',
      category: 'Coffee Shop',
      page_token_enc: encPage.ciphertext,
      token_iv: encPage.iv,
      token_tag: encPage.tag,
      status: 'connected',
    });

    // Scheduling, Pause, Resume, Cancel persistence
    const futureIso = new Date(Date.now() + 3_600_000).toISOString();
    const scheduled = await createPostWithTargets({
      userId: reg.user.id,
      postType: 'photo',
      caption: 'Scheduled post test',
      firstComment: null,
      mediaIds: [],
      targetPageIds: [page.id],
      scheduledAt: futureIso,
      status: 'scheduled',
    });
    expect((await updatePostFields(scheduled.id, { status: 'paused' }))?.status).toBe('paused');
    expect((await updatePostFields(scheduled.id, { status: 'cancelled' }))?.status).toBe(
      'cancelled'
    );

    // Auto-Reply CRUD + Sandbox Tester against real saved rules
    const rule = await createRuleForUser(reg.user.id, {
      page_id: page.id,
      name: 'Location Rule',
      match_type: 'keyword_contains',
      keywords_json: ['ទីតាំង', 'location'],
      reply_text: 'សួស្តី {{user_name}}! ទីតាំង {{page_name}} នៅភ្នំពេញ!',
      enabled: true,
    });
    expect(rule).not.toBeNull();

    const sandbox = await processIncomingCommentEvent(
      {
        fbPageId: page.page_id,
        commentId: `sandbox_${Date.now()}`,
        postRef: 'post_1',
        commenterFbId: 'fb_customer_1',
        message: 'បង សុំទីតាំងហាងផង',
      },
      { skipJitterDelay: true, sandboxMode: true }
    );
    expect(sandbox.replied).toBe(true);
    expect(sandbox.sandbox).toBe(true);
    expect(sandbox.replyText).toContain('Angkor Coffee KH');
    expect(sandbox.replyText).not.toContain('{{page_name}}');

    // Toggle & delete rule
    expect((await updateRuleForUser(reg.user.id, rule!.id, { enabled: false }))?.enabled).toBe(
      false
    );
    expect(await deleteRuleForUser(reg.user.id, rule!.id)).toBe(true);
    expect(await listRulesForUser(reg.user.id)).toHaveLength(0);
  });

  it('protects POST /api/cron/publish-scheduled strictly with Bearer CRON_SECRET', async () => {
    const prevSecret = process.env.CRON_SECRET;
    process.env.CRON_SECRET = 'super_secure_cron_secret_test_value_12345';

    try {
      const noAuthReq = new NextRequest('http://localhost:3000/api/cron/publish-scheduled', {
        method: 'POST',
      });
      const noAuthRes = await cronPublishPost(noAuthReq);
      expect(noAuthRes.status).toBe(401);

      const wrongAuthReq = new NextRequest('http://localhost:3000/api/cron/publish-scheduled', {
        method: 'POST',
        headers: { Authorization: 'Bearer wrong_secret' },
      });
      const wrongAuthRes = await cronPublishPost(wrongAuthReq);
      expect(wrongAuthRes.status).toBe(401);

      const validReq = new NextRequest('http://localhost:3000/api/cron/publish-scheduled', {
        method: 'POST',
        headers: { Authorization: 'Bearer super_secure_cron_secret_test_value_12345' },
      });
      const validRes = await cronPublishPost(validReq);
      expect(validRes.status).toBe(200);
      const json = await validRes.json();
      expect(json.ok).toBe(true);
      expect(json.scheduledPosts.claimed).toBe(0);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.CRON_SECRET;
      } else {
        process.env.CRON_SECRET = prevSecret;
      }
    }
  });

  it('never crashes with 500 on Vercel production without env vars and preserves live origin on /api/auth/google', async () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSession = process.env.SESSION_SECRET;
    const prevKey = process.env.TOKEN_ENCRYPTION_KEY;
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;

    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      delete process.env.SESSION_SECRET;
      delete process.env.TOKEN_ENCRYPTION_KEY;
      delete process.env.NEXT_PUBLIC_APP_URL;

      const req = new NextRequest('https://studio-post-z1wh.vercel.app/api/auth/google?next=%2F');
      const res = await googleOAuthStart(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(
        'https://studio-post-z1wh.vercel.app/login?error=google_not_configured'
      );
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      if (prevSession === undefined) delete process.env.SESSION_SECRET;
      else process.env.SESSION_SECRET = prevSession;
      if (prevKey === undefined) delete process.env.TOKEN_ENCRYPTION_KEY;
      else process.env.TOKEN_ENCRYPTION_KEY = prevKey;
      if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
    }
  });

  it('validates Facebook Connect Hub token input, preserves dynamic OAuth redirectUri, and inspects User & Page Graph tokens', async () => {
    // 1. Dynamic live origin redirectUri preserved in OAuth dialog URL
    const oauthUrl = buildFacebookOAuthUrl(
      'csrf_state_123',
      'https://studio-post-z1wh.vercel.app/api/auth/facebook/callback'
    );
    const parsedOAuth = new URL(oauthUrl);
    expect(parsedOAuth.searchParams.get('redirect_uri')).toBe(
      'https://studio-post-z1wh.vercel.app/api/auth/facebook/callback'
    );
    expect(parsedOAuth.searchParams.get('state')).toBe('csrf_state_123');

    // 2. Direct token Zod validation rejects empty, short, or whitespace-containing tokens
    expect(connectFacebookTokenSchema.safeParse({ accessToken: 'short' }).success).toBe(false);
    expect(
      connectFacebookTokenSchema.safeParse({ accessToken: 'EAAG1234567890 invalid space' }).success
    ).toBe(false);
    expect(
      connectFacebookTokenSchema.safeParse({
        accessToken: 'EAAGm0PX4ZCpsBA1234567890ValidGraphTokenExample',
      }).success
    ).toBe(true);

    // 3. Direct User Access Token inspection discovers profile + managed Pages
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'fb_u_1', name: 'Thanun Rom' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              { permission: 'pages_show_list', status: 'granted' },
              { permission: 'pages_manage_posts', status: 'granted' },
            ],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 'fb_page_101',
                name: 'Studio Post Official',
                category: 'Software',
                access_token: 'EAAG_PAGE_TOKEN_101',
                tasks: ['MANAGE', 'CREATE_CONTENT'],
              },
            ],
          }),
          { status: 200 }
        )
      )
      // 4. Direct single Page Access Token inspection (when /me/permissions is rejected for Page nodes)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'fb_page_202', name: 'Phnom Penh Boutique' }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { message: '(#100) Edge permissions not supported on Page', code: 100 },
          }),
          { status: 400 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'fb_page_202',
            name: 'Phnom Penh Boutique',
            category: 'Clothing Store',
          }),
          { status: 200 }
        )
      );

    try {
      const userRes = await inspectDirectFacebookToken('EAAG_USER_TOKEN_EXAMPLE_1234567890');
      expect(userRes.kind).toBe('user');
      if (userRes.kind === 'user') {
        expect(userRes.fbUserName).toBe('Thanun Rom');
        expect(userRes.pages).toHaveLength(1);
        expect(userRes.pages[0]?.id).toBe('fb_page_101');
      }

      const pageRes = await inspectDirectFacebookToken('EAAG_PAGE_TOKEN_EXAMPLE_1234567890');
      expect(pageRes.kind).toBe('page');
      if (pageRes.kind === 'page') {
        expect(pageRes.page.id).toBe('fb_page_202');
        expect(pageRes.page.category).toBe('Clothing Store');
      }
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
