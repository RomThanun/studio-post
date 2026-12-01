import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie } from '@/lib/security/auth';
import { getServerEnv } from '@/lib/security/env';
import { getClientIp } from '@/lib/security/middleware';
import { createSupabaseAuthClient } from '@/backend/db/supabase';
import { upsertUserProfile } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * GET /api/auth/callback
 * Completes Supabase OAuth (e.g. Google Login) code exchange, syncs `public.users`,
 * sets signed HttpOnly cookies, and redirects to the dashboard.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const env = getServerEnv();
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next') ?? '/';
  const safeNext = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/';

  const authClient = createSupabaseAuthClient();
  if (!code || !authClient) {
    const loginUrl = new URL('/login', env.appUrl);
    loginUrl.searchParams.set('error', 'oauth_callback_failed');
    return NextResponse.redirect(loginUrl);
  }

  const { data, error } = await authClient.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    const loginUrl = new URL('/login', env.appUrl);
    loginUrl.searchParams.set('error', 'oauth_callback_failed');
    return NextResponse.redirect(loginUrl);
  }

  const displayName =
    (data.user.user_metadata?.full_name as string | undefined) ??
    (data.user.user_metadata?.name as string | undefined) ??
    data.user.email?.split('@')[0] ??
    'Studio Post User';

  const avatarUrl =
    (data.user.user_metadata?.avatar_url as string | undefined) ??
    (data.user.user_metadata?.picture as string | undefined) ??
    null;

  const profile = await upsertUserProfile({
    id: data.user.id,
    email: data.user.email ?? null,
    name: displayName,
    avatar_url: avatarUrl,
  });

  await recordAuditLog({
    userId: profile.id,
    action: 'auth.login',
    objectRef: profile.id,
    ipAddress: getClientIp(req),
    metadata: { provider: 'google_oauth' },
  });

  const redirectRes = NextResponse.redirect(new URL(safeNext, env.appUrl));
  attachSessionCookie(
    redirectRes,
    {
      sub: profile.id,
      email: profile.email,
      name: profile.name,
      avatarUrl: profile.avatar_url ?? null,
      role: profile.role,
      scope: 'web',
    },
    data.session?.access_token ?? null
  );
  return redirectRes;
}
