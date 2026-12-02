import { NextRequest, NextResponse } from 'next/server';
import { generateSecureToken, parseEncryptionKey } from '@/lib/security/crypto';
import { attachOAuthStateCookie, getAuthenticatedSession } from '@/lib/security/auth';
import {
  buildFacebookOAuthUrl,
  isMetaConfigured,
  REQUIRED_META_SCOPES,
} from '@/backend/services/meta-graph';

export const runtime = 'nodejs';

/**
 * GET /api/auth/facebook/start
 * 1. Verifies the visitor has an active authenticated Studio Post session.
 * 2. Verifies Meta App credentials & AES-256 encryption key readiness.
 * 3. Generates a cryptographically random CSRF `state` token in an HttpOnly cookie.
 * 4. Redirects to Meta OAuth 2.0 dialog with official Page management scopes.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || req.nextUrl.origin;

  const session = await getAuthenticatedSession();
  if (!session) {
    const loginUrl = new URL('/login', baseUrl);
    loginUrl.searchParams.set('next', '/accounts/connect');
    return NextResponse.redirect(loginUrl);
  }

  if (!isMetaConfigured()) {
    const redirectUrl = new URL('/accounts/connect', baseUrl);
    redirectUrl.searchParams.set('oauth_error', 'meta_not_configured');
    redirectUrl.searchParams.set('required_scopes', REQUIRED_META_SCOPES.join(','));
    return NextResponse.redirect(redirectUrl);
  }

  try {
    parseEncryptionKey();
  } catch {
    const redirectUrl = new URL('/accounts/connect', baseUrl);
    redirectUrl.searchParams.set('oauth_error', 'missing_encryption_key');
    return NextResponse.redirect(redirectUrl);
  }

  const redirectUri =
    process.env.META_OAUTH_REDIRECT_URI?.trim() || `${baseUrl}/api/auth/facebook/callback`;
  const state = generateSecureToken(32);
  const authUrl = buildFacebookOAuthUrl(state, redirectUri);

  const response = NextResponse.redirect(authUrl);
  attachOAuthStateCookie(response, state);
  return response;
}
