import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  clearOAuthStateCookie,
  getAuthenticatedSession,
  OAUTH_STATE_COOKIE_NAME,
} from '@/lib/security/auth';
import { encryptToken, safeEqual } from '@/lib/security/crypto';
import { getClientIp } from '@/lib/security/middleware';
import {
  exchangeCodeForShortLivedToken,
  exchangeForLongLivedToken,
  fetchFacebookProfile,
  fetchManagedPages,
  isMetaConfigured,
  REQUIRED_META_SCOPES,
} from '@/backend/services/meta-graph';
import {
  listUserPages,
  upsertMetaConnection,
  upsertUserPage,
} from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * GET /api/auth/facebook/callback
 * 1. Requires an authenticated Studio Post user session.
 * 2. Verifies `state` against HttpOnly cookie (`timingSafeEqual`) to prevent CSRF.
 * 3. Exchanges `code` -> short-lived token -> long-lived (~60-day) user token.
 * 4. Calls `/me` + `/me/accounts` to fetch managed Facebook Pages & Page tokens.
 * 5. Encrypts User & Page tokens with AES-256-GCM before storing in PostgreSQL.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || req.nextUrl.origin;
  const ip = getClientIp(req);
  const { searchParams } = new URL(req.url);

  const session = await getAuthenticatedSession();
  if (!session) {
    const loginUrl = new URL('/login', baseUrl);
    loginUrl.searchParams.set('next', '/accounts');
    const res = NextResponse.redirect(loginUrl);
    clearOAuthStateCookie(res);
    return res;
  }

  const oauthError = searchParams.get('error');
  if (oauthError) {
    const failRedirect = NextResponse.redirect(
      `${baseUrl}/accounts/connect?oauth_error=${encodeURIComponent(oauthError)}`
    );
    clearOAuthStateCookie(failRedirect);
    return failRedirect;
  }

  const stateParam = searchParams.get('state') ?? '';
  const code = searchParams.get('code') ?? '';
  const stateCookie = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value ?? '';

  // Strict CSRF state verification using constant-time comparison
  if (!stateParam || !stateCookie || !safeEqual(stateParam, stateCookie)) {
    const res = NextResponse.json(
      { error: 'Invalid or expired OAuth state parameter (CSRF protection triggered).' },
      { status: 403 }
    );
    clearOAuthStateCookie(res);
    return res;
  }

  if (!code || !isMetaConfigured()) {
    const failRedirect = NextResponse.redirect(
      `${baseUrl}/accounts/connect?oauth_error=meta_not_configured`
    );
    clearOAuthStateCookie(failRedirect);
    return failRedirect;
  }

  const redirectUri =
    process.env.META_OAUTH_REDIRECT_URI?.trim() || `${baseUrl}/api/auth/facebook/callback`;

  try {
    // 1. Exchange authorization code for short-lived token
    const shortLived = await exchangeCodeForShortLivedToken(code, redirectUri);

    // 2. Immediately exchange for long-lived user access token (~60 days)
    const longLived = await exchangeForLongLivedToken(shortLived.access_token);
    const expiresAt = longLived.expires_in
      ? new Date(Date.now() + longLived.expires_in * 1000).toISOString()
      : new Date(Date.now() + 60 * 86_400_000).toISOString();

    // 3. Fetch Facebook profile & managed Pages from Meta Graph API
    const [profile, managedPages, existingPages] = await Promise.all([
      fetchFacebookProfile(longLived.access_token),
      fetchManagedPages(longLived.access_token),
      listUserPages(session.sub),
    ]);

    const existingPageIdMap = new Map(existingPages.map((p) => [p.page_id, p.id]));

    // 4. Encrypt User access token using AES-256-GCM before storage
    const encryptedUserToken = encryptToken(longLived.access_token, { aad: session.sub });

    await upsertMetaConnection({
      user_id: session.sub,
      fb_user_id: profile.id,
      fb_user_name: profile.name,
      access_token_enc: encryptedUserToken.ciphertext,
      token_iv: encryptedUserToken.iv,
      token_tag: encryptedUserToken.tag,
      scopes_json: profile.grantedScopes,
      expires_at: expiresAt,
    });

    const missingScopes = REQUIRED_META_SCOPES.filter(
      (scope) => !profile.grantedScopes.includes(scope)
    );
    const defaultPageStatus = missingScopes.length > 0 ? 'permission_issue' : 'connected';

    // 5. Encrypt every Page access token using AES-256-GCM before storage
    for (const fbPage of managedPages) {
      // Preserve existing row UUID on reconnect so AAD always matches stored row id
      const pageUuid = existingPageIdMap.get(fbPage.id) ?? crypto.randomUUID();
      const encryptedPageToken = encryptToken(fbPage.access_token, { aad: pageUuid });
      const canPost =
        !fbPage.tasks ||
        fbPage.tasks.includes('CREATE_CONTENT') ||
        fbPage.tasks.includes('MANAGE');

      await upsertUserPage({
        id: pageUuid,
        user_id: session.sub,
        page_id: fbPage.id,
        name: fbPage.name,
        category: fbPage.category ?? null,
        page_token_enc: encryptedPageToken.ciphertext,
        token_iv: encryptedPageToken.iv,
        token_tag: encryptedPageToken.tag,
        status: canPost ? defaultPageStatus : 'permission_issue',
      });
    }

    // 6. Write security audit log (strictly without any token values)
    await recordAuditLog({
      userId: session.sub,
      action: 'oauth.facebook.connected',
      objectRef: `pages:${managedPages.length}`,
      ipAddress: ip,
      metadata: {
        fb_user_name: profile.name,
        synced_pages: managedPages.length,
        granted_scopes_count: profile.grantedScopes.length,
        missing_scopes: missingScopes,
      },
    });

    const redirectRes = NextResponse.redirect(
      `${baseUrl}/accounts?connected=1&synced=${managedPages.length}`
    );
    clearOAuthStateCookie(redirectRes);
    return redirectRes;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'OAuth exchange failed';
    const failRedirect = NextResponse.redirect(
      `${baseUrl}/accounts/connect?oauth_error=${encodeURIComponent(message.slice(0, 140))}`
    );
    clearOAuthStateCookie(failRedirect);
    return failRedirect;
  }
}
