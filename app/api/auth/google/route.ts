import { NextRequest, NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/security/env';
import { createSupabaseAuthClient } from '@/backend/db/supabase';

export const runtime = 'nodejs';

/**
 * GET /api/auth/google
 * Starts Supabase Google OAuth login flow and redirects to Google consent screen.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const env = getServerEnv();
  const nextPath = new URL(req.url).searchParams.get('next') ?? '/';
  const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/';

  const authClient = createSupabaseAuthClient();
  if (!authClient) {
    const loginUrl = new URL('/login', env.appUrl);
    loginUrl.searchParams.set('error', 'google_not_configured');
    return NextResponse.redirect(loginUrl);
  }

  const callbackUrl = new URL('/api/auth/callback', env.appUrl);
  callbackUrl.searchParams.set('next', safeNext);

  const { data, error } = await authClient.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: callbackUrl.toString(),
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    const loginUrl = new URL('/login', env.appUrl);
    loginUrl.searchParams.set('error', 'google_oauth_failed');
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.redirect(data.url);
}
