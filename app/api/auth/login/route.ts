import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { loginSchema } from '@/lib/security/validation';
import { createSupabaseAuthClient } from '@/backend/db/supabase';
import { authenticateLocalUser, upsertUserProfile } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/auth/login
 * Authenticates via Supabase Auth (or local scrypt store when Supabase env is not configured yet)
 * and issues a signed HttpOnly session cookie.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = await validateJsonBody(req, loginSchema);
  if (!parsed.ok) return parsed.response;

  const { email, password } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const ip = getClientIp(req);

  const authClient = createSupabaseAuthClient();

  if (authClient) {
    const { data, error } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        {
          error:
            'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ · Invalid email or password.',
        },
        { status: 401 }
      );
    }

    const displayName =
      (data.user.user_metadata?.full_name as string | undefined) ??
      (data.user.user_metadata?.name as string | undefined) ??
      normalizedEmail.split('@')[0] ??
      'Studio Post User';

    const avatarUrl =
      (data.user.user_metadata?.avatar_url as string | undefined) ??
      (data.user.user_metadata?.picture as string | undefined) ??
      null;

    const profile = await upsertUserProfile({
      id: data.user.id,
      email: data.user.email ?? normalizedEmail,
      name: displayName,
      avatar_url: avatarUrl,
    });

    await recordAuditLog({
      userId: profile.id,
      action: 'auth.login',
      objectRef: profile.id,
      ipAddress: ip,
      metadata: { provider: 'supabase_email' },
    });

    const res = NextResponse.json({ user: profile });
    attachSessionCookie(
      res,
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
    return res;
  }

  // Local dev scrypt verification when Supabase env is not configured yet
  const user = await authenticateLocalUser({
    email: normalizedEmail,
    password,
  });

  if (!user) {
    return NextResponse.json(
      {
        error:
          'អ៊ីមែល ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ · Invalid email or password.',
      },
      { status: 401 }
    );
  }

  await recordAuditLog({
    userId: user.id,
    action: 'auth.login',
    objectRef: user.id,
    ipAddress: ip,
    metadata: { provider: 'local_email' },
  });

  const res = NextResponse.json({ user });
  attachSessionCookie(res, {
    sub: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatar_url ?? null,
    role: user.role,
    scope: 'web',
  });
  return res;
}
