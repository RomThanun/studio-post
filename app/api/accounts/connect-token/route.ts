import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { connectFacebookTokenSchema } from '@/lib/security/validation';
import { encryptToken, parseEncryptionKey } from '@/lib/security/crypto';
import {
  listUserMetaConnections,
  listUserPages,
  upsertMetaConnection,
  upsertUserPage,
} from '@/backend/db/repository';
import { toPublicMetaConnection, toPublicPage } from '@/backend/db/types';
import {
  exchangeForLongLivedToken,
  inspectDirectFacebookToken,
  isMetaConfigured,
  MetaGraphError,
  REQUIRED_META_SCOPES,
} from '@/backend/services/meta-graph';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/accounts/connect-token
 * Connects a Facebook Account or Page using an official Meta Graph API Access Token
 * (User Access Token or Page Access Token from Meta Graph API Explorer / Business System User).
 * - Never accepts or stores Facebook passwords.
 * - Verifies token directly against live Meta Graph API.
 * - Automatically upgrades User token to ~60-day long-lived token when Meta App credentials are set.
 * - Encrypts all tokens with AES-256-GCM before storing in PostgreSQL.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, connectFacebookTokenSchema);
  if (!parsed.ok) return parsed.response;

  try {
    parseEncryptionKey();
  } catch {
    return NextResponse.json(
      {
        error:
          'មិនទាន់បានកំណត់ TOKEN_ENCRYPTION_KEY (64 តួអក្សរ hex) ក្នុង Vercel Environment Variables នៅឡើយទេ។ សូមចុច "Generate Key" ខាងលើ រួចបញ្ចូលក្នុង Vercel Settings → Environment Variables ជាមុនសិន!',
        code: 'MISSING_ENCRYPTION_KEY',
      },
      { status: 400 }
    );
  }

  const rawToken = parsed.data.accessToken;
  const ip = getClientIp(req);

  try {
    // 1. Verify token against real Meta Graph API
    let tokenToUse = rawToken;
    let inspected = await inspectDirectFacebookToken(tokenToUse);
    let expiresAt: string | null = new Date(Date.now() + 60 * 86_400_000).toISOString();

    // 2. If User Access Token AND Meta App credentials are configured, try upgrading to ~60-day long-lived token
    if (inspected.kind === 'user' && isMetaConfigured()) {
      try {
        const longLived = await exchangeForLongLivedToken(rawToken);
        if (longLived.access_token) {
          tokenToUse = longLived.access_token;
          if (longLived.expires_in) {
            expiresAt = new Date(Date.now() + longLived.expires_in * 1000).toISOString();
          }
          inspected = await inspectDirectFacebookToken(tokenToUse);
        }
      } catch {
        // Keep the verified token as-is if token belongs to a different Meta App (e.g. Graph API Explorer)
      }
    }

    const existingPages = await listUserPages(auth.session.sub);
    const existingByFbId = new Map(existingPages.map((p) => [p.page_id, p.id]));

    let accountName = 'Facebook Account';
    let syncedPagesCount = 0;

    if (inspected.kind === 'user') {
      accountName = inspected.fbUserName;

      if (inspected.pages.length === 0) {
        return NextResponse.json(
          {
            error:
              'Token ត្រឹមត្រូវ ប៉ុន្តែរកមិនឃើញ Facebook Page ដែលអាចគ្រប់គ្រងបានទេ។ សូមធីកសិទ្ធិ "pages_show_list" និង "pages_manage_posts" ក្នុង Meta Graph API Explorer ហើយបង្កើត Token ម្តងទៀត!',
            code: 'NO_MANAGED_PAGES',
          },
          { status: 400 }
        );
      }

      const encryptedUserToken = encryptToken(tokenToUse, { aad: auth.session.sub });
      await upsertMetaConnection({
        user_id: auth.session.sub,
        fb_user_id: inspected.fbUserId,
        fb_user_name: inspected.fbUserName,
        access_token_enc: encryptedUserToken.ciphertext,
        token_iv: encryptedUserToken.iv,
        token_tag: encryptedUserToken.tag,
        scopes_json: inspected.grantedScopes,
        expires_at: expiresAt,
      });

      const missingRequired = REQUIRED_META_SCOPES.filter(
        (s) => s === 'pages_manage_posts' && !inspected.grantedScopes.includes(s)
      );
      const baseStatus = missingRequired.length > 0 ? 'permission_issue' : 'connected';

      for (const fbPage of inspected.pages) {
        const pageUuid = existingByFbId.get(fbPage.id) ?? crypto.randomUUID();
        existingByFbId.set(fbPage.id, pageUuid);
        const encPage = encryptToken(fbPage.access_token, { aad: pageUuid });
        const canPost =
          !fbPage.tasks ||
          fbPage.tasks.includes('CREATE_CONTENT') ||
          fbPage.tasks.includes('MANAGE');

        await upsertUserPage({
          id: pageUuid,
          user_id: auth.session.sub,
          page_id: fbPage.id,
          name: fbPage.name,
          category: fbPage.category ?? null,
          page_token_enc: encPage.ciphertext,
          token_iv: encPage.iv,
          token_tag: encPage.tag,
          status: canPost ? baseStatus : 'permission_issue',
        });
        syncedPagesCount += 1;
      }
    } else {
      // Single Page Access Token
      const fbPage = inspected.page;
      accountName = fbPage.name;

      const encryptedConnToken = encryptToken(fbPage.access_token, { aad: auth.session.sub });
      await upsertMetaConnection({
        user_id: auth.session.sub,
        fb_user_id: `page_${fbPage.id}`,
        fb_user_name: `${fbPage.name} (Page Token)`,
        access_token_enc: encryptedConnToken.ciphertext,
        token_iv: encryptedConnToken.iv,
        token_tag: encryptedConnToken.tag,
        scopes_json: ['page_access_token'],
        expires_at: null,
      });

      const pageUuid = existingByFbId.get(fbPage.id) ?? crypto.randomUUID();
      const encPage = encryptToken(fbPage.access_token, { aad: pageUuid });
      await upsertUserPage({
        id: pageUuid,
        user_id: auth.session.sub,
        page_id: fbPage.id,
        name: fbPage.name,
        category: fbPage.category ?? 'Facebook Page',
        page_token_enc: encPage.ciphertext,
        token_iv: encPage.iv,
        token_tag: encPage.tag,
        status: 'connected',
      });
      syncedPagesCount = 1;
    }

    await recordAuditLog({
      userId: auth.session.sub,
      action: 'oauth.facebook.token_connected',
      objectRef: `pages:${syncedPagesCount}`,
      ipAddress: ip,
      metadata: {
        kind: inspected.kind,
        account_name: accountName,
        synced_pages: syncedPagesCount,
      },
    });

    const [updatedPages, updatedConnections] = await Promise.all([
      listUserPages(auth.session.sub),
      listUserMetaConnections(auth.session.sub),
    ]);

    return NextResponse.json(
      {
        connected: true,
        kind: inspected.kind,
        accountName,
        syncedPages: syncedPagesCount,
        pages: updatedPages.map(toPublicPage),
        metaConnections: updatedConnections.map(toPublicMetaConnection),
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof MetaGraphError) {
      return NextResponse.json(
        {
          error: `Meta Graph API បដិសេធ Token នេះ: ${err.message}`,
          code: 'META_TOKEN_INVALID',
        },
        { status: 400 }
      );
    }
    const msg =
      err instanceof Error ? err.message : 'មិនអាចភ្ជាប់ Facebook Access Token បានទេ។';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
