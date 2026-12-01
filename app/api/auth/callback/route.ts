import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, SB_PKCE_COOKIE_NAME } from '@/lib/security/auth';
import { getServerEnv } from '@/lib/security/env';
import { getClientIp } from '@/lib/security/middleware';
import { createSupabaseAuthClient } from '@/backend/db/supabase';
import { upsertUserProfile } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * GET /api/auth/callback
 * Completes Supabase OAuth (Google Login / email confirmation) PKCE code exchange,
 * syncs `public.users`, sets signed HttpOnly cookies, and redirects to the dashboard.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const env = getServerEnv();
  const baseUrl = req.nextUrl.origin || env.appUrl;
  const code = req.nextUrl.searchParams.get('code');
  const nextParam = req.nextUrl.searchParams.get('next') ?? '/';
  const safeNext = nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : '/';

  const clearPkceCookie = (res: NextResponse) => {
    res.cookies.set(SB_PKCE_COOKIE_NAME, '', {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return res;
  };

  try {
    const pkceBag = new Map<string, string>();
    const rawPkce = req.cookies.get(SB_PKCE_COOKIE_NAME)?.value;
    if (rawPkce) {
      try {
        const parsed = JSON.parse(rawPkce) as Record<string, string>;
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string') pkceBag.set(k, v);
        }
      } catch {
        // Ignore malformed cookie
      }
    }

    const authClient = createSupabaseAuthClient(null, {
      flowType: 'pkce',
      storage: {
        getItem: (key) => pkceBag.get(key) ?? null,
        setItem: (key, value) => {
          pkceBag.set(key, value);
        },
        removeItem: (key) => {
          pkceBag.delete(key);
        },
      },
    });

    if (!code || !authClient) {
      const loginUrl = new URL('/login', baseUrl);
      loginUrl.searchParams.set('error', 'oauth_callback_failed');
      return clearPkceCookie(NextResponse.redirect(loginUrl));
    }

    const { data, error } = await authClient.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      const loginUrl = new URL('/login', baseUrl);
      loginUrl.searchParams.set('error', 'oauth_callback_failed');
      return clearPkceCookie(NextResponse.redirect(loginUrl));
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

    const redirectRes = NextResponse.redirect(new URL(safeNext, baseUrl));
    clearPkceCookie(redirectRes);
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
  } catch (err) {
    console.error('[auth/callback] error:', err instanceof Error ? err.message : err);
    const loginUrl = new URL('/login', baseUrl);
    loginUrl.searchParams.set('error', 'oauth_callback_failed');
    return clearPkceCookie(NextResponse.redirect(loginUrl));
  }
}
