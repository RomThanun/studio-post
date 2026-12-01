import { NextRequest, NextResponse } from 'next/server';
import {
  attachSessionCookie,
  getSupabaseAccessCookie,
  requireAuthenticatedUser,
} from '@/lib/security/auth';
import { getServerEnv, isSupabaseConfigured } from '@/lib/security/env';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { updateProfileSchema } from '@/lib/security/validation';
import {
  getTelegramLinkForUser,
  getUserById,
  upsertUserProfile,
} from '@/backend/db/repository';
import { createSupabaseAuthClient } from '@/backend/db/supabase';
import { isMetaConfigured } from '@/backend/services/meta-graph';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const [user, telegramLink] = await Promise.all([
    getUserById(auth.session.sub),
    getTelegramLinkForUser(auth.session.sub),
  ]);

  const env = getServerEnv();
  return NextResponse.json({
    user: user ?? {
      id: auth.session.sub,
      email: auth.session.email,
      name: auth.session.name,
      avatar_url: auth.session.avatarUrl ?? null,
      role: auth.session.role,
      plan_status: 'trial',
      trial_ends_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
      created_at: new Date().toISOString(),
    },
    scope: auth.session.scope,
    telegram: telegramLink
      ? {
          linked: true,
          username: telegramLink.username,
          notify_published: telegramLink.notify_published,
          notify_failed: telegramLink.notify_failed,
          notify_autoreply: telegramLink.notify_autoreply,
        }
      : { linked: false },
    runtimeMode: {
      supabaseConfigured: isSupabaseConfigured(),
      metaConfigured: isMetaConfigured(),
      storageProvider: env.storageProvider,
    },
  });
}

/**
 * PATCH /api/auth/me
 * Updates the authenticated user's profile display name in `public.users` (and Supabase Auth metadata)
 * and re-signs the session cookie.
 */
export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, updateProfileSchema);
  if (!parsed.ok) return parsed.response;

  const existing = await getUserById(auth.session.sub);
  const updated = await upsertUserProfile({
    id: auth.session.sub,
    email: existing?.email ?? auth.session.email,
    name: parsed.data.name,
    avatar_url: existing?.avatar_url ?? auth.session.avatarUrl ?? null,
  });

  const sbAccess = await getSupabaseAccessCookie();
  if (sbAccess) {
    try {
      const sbAuth = createSupabaseAuthClient(sbAccess);
      await sbAuth?.auth.updateUser({
        data: { full_name: parsed.data.name, name: parsed.data.name },
      });
    } catch {
      // public.users already updated
    }
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'profile.updated',
    objectRef: auth.session.sub,
    ipAddress: getClientIp(req),
  });

  const res = NextResponse.json({ user: updated });
  attachSessionCookie(
    res,
    {
      sub: updated.id,
      email: updated.email,
      name: updated.name,
      avatarUrl: updated.avatar_url ?? null,
      role: updated.role,
      scope: auth.session.scope,
    },
    sbAccess
  );
  return res;
}
