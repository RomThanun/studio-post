import { NextRequest, NextResponse } from 'next/server';
import { generateSecureToken } from '@/lib/security/crypto';
import { attachOAuthStateCookie, getAuthenticatedSession } from '@/lib/security/auth';
import { getServerEnv } from '@/lib/security/env';
import {
  buildFacebookOAuthUrl,
  isMetaConfigured,
  REQUIRED_META_SCOPES,
} from '@/backend/services/meta-graph';

export const runtime = 'nodejs';

/**
 * GET /api/auth/facebook/start
 * 1. Verifies the visitor has an active authenticated Studio Post session.
 * 2. Generates a cryptographically random CSRF `state` token in an HttpOnly cookie.
 * 3. Redirects to Meta OAuth 2.0 dialog with official Page management scopes.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const env = getServerEnv();
  const baseUrl = env.appUrl || req.nextUrl.origin;

  const session = await getAuthenticatedSession();
  if (!session) {
    const loginUrl = new URL('/login', baseUrl);
    loginUrl.searchParams.set('next', '/accounts');
    return NextResponse.redirect(loginUrl);
  }

  if (!isMetaConfigured()) {
    const redirectUrl = new URL('/accounts', baseUrl);
    redirectUrl.searchParams.set('oauth_error', 'meta_not_configured');
    redirectUrl.searchParams.set('required_scopes', REQUIRED_META_SCOPES.join(','));
    return NextResponse.redirect(redirectUrl);
  }

  const state = generateSecureToken(32);
  const authUrl = buildFacebookOAuthUrl(state);

  const response = NextResponse.redirect(authUrl);
  attachOAuthStateCookie(response, state);
  return response;
}
