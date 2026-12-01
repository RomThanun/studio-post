import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { registerSchema } from '@/lib/security/validation';
import { createSupabaseAuthClient, getSupabaseAdminClient } from '@/backend/db/supabase';
import { createLocalAuthUser, upsertUserProfile } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/auth/register
 * Creates a real user account via Supabase Auth (or local scrypt fallback before Supabase env is set),
 * persists the profile row in `public.users`, and issues a signed HttpOnly session cookie.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = await validateJsonBody(req, registerSchema);
  if (!parsed.ok) return parsed.response;

  const { name, email, password } = parsed.data;
  const normalizedEmail = email.trim().toLowerCase();
  const ip = getClientIp(req);

  const authClient = createSupabaseAuthClient();
  const adminClient = getSupabaseAdminClient();

  if (authClient) {
    try {
      let authUserId: string | null = null;
      let accessToken: string | null = null;
      let avatarUrl: string | null = null;

      if (adminClient) {
        const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
          email: normalizedEmail,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: name.trim(),
            name: name.trim(),
          },
        });

        if (createErr) {
          const duplicate =
            createErr.message.toLowerCase().includes('already') ||
            createErr.message.toLowerCase().includes('exists') ||
            createErr.status === 422;
          return NextResponse.json(
            {
              error: duplicate
                ? 'អ៊ីមែលនេះត្រូវបានចុះឈ្មោះរួចហើយ · An account with this email already exists.'
                : createErr.message,
            },
            { status: duplicate ? 409 : 400 }
          );
        }

        authUserId = created.user?.id ?? null;
        avatarUrl =
          (created.user?.user_metadata?.avatar_url as string | undefined) ?? null;

        // Establish a real Supabase Auth session token as well
        const { data: signedIn } = await authClient.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        accessToken = signedIn.session?.access_token ?? null;
      } else {
        const { data: signedUp, error: signUpErr } = await authClient.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              full_name: name.trim(),
              name: name.trim(),
            },
          },
        });

        if (signUpErr || !signedUp.user) {
          return NextResponse.json(
            {
              error:
                signUpErr?.message ??
                'មិនអាចបង្កើតគណនីបានទេ · Could not create account.',
            },
            { status: 400 }
          );
        }

        authUserId = signedUp.user.id;
        accessToken = signedUp.session?.access_token ?? null;
        avatarUrl =
          (signedUp.user.user_metadata?.avatar_url as string | undefined) ?? null;
      }

      if (!authUserId) {
        return NextResponse.json(
          { error: 'មិនអាចបង្កើតគណនីបានទេ · Failed to create user record.' },
          { status: 500 }
        );
      }

      const profile = await upsertUserProfile({
        id: authUserId,
        email: normalizedEmail,
        name: name.trim(),
        avatar_url: avatarUrl,
      });

      await recordAuditLog({
        userId: profile.id,
        action: 'auth.registered',
        objectRef: profile.id,
        ipAddress: ip,
        metadata: { provider: 'supabase_email' },
      });

      const res = NextResponse.json({ user: profile }, { status: 201 });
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
        accessToken
      );
      return res;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Registration failed unexpectedly.';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  // Local dev scrypt-hashed auth (empty workspace, no fake data) when Supabase env is not set yet
  const localResult = await createLocalAuthUser({
    name: name.trim(),
    email: normalizedEmail,
    password,
  });

  if (!localResult.ok) {
    return NextResponse.json({ error: localResult.error }, { status: 409 });
  }

  await recordAuditLog({
    userId: localResult.user.id,
    action: 'auth.registered',
    objectRef: localResult.user.id,
    ipAddress: ip,
    metadata: { provider: 'local_email' },
  });

  const res = NextResponse.json({ user: localResult.user }, { status: 201 });
  attachSessionCookie(res, {
    sub: localResult.user.id,
    email: localResult.user.email,
    name: localResult.user.name,
    avatarUrl: localResult.user.avatar_url ?? null,
    role: localResult.user.role,
    scope: 'web',
  });
  return res;
}
