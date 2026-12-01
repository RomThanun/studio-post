import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { changePasswordSchema } from '@/lib/security/validation';
import { createSupabaseAuthClient, getSupabaseAdminClient } from '@/backend/db/supabase';
import { getUserById, updateLocalUserPassword } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/auth/password
 * Verifies the authenticated user's current password and updates to the new password
 * via Supabase Auth (or local scrypt store when Supabase env is not configured yet).
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, changePasswordSchema);
  if (!parsed.ok) return parsed.response;

  const { currentPassword, newPassword } = parsed.data;
  const user = await getUserById(auth.session.sub);
  const email = user?.email ?? auth.session.email;

  const authClient = createSupabaseAuthClient();
  const adminClient = getSupabaseAdminClient();

  if (authClient && email) {
    // Re-authenticate with current password first to verify ownership
    const { error: signInErr } = await authClient.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (signInErr) {
      return NextResponse.json(
        {
          error:
            'ពាក្យសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវ · Current password is incorrect.',
        },
        { status: 400 }
      );
    }

    if (adminClient) {
      const { error: updErr } = await adminClient.auth.admin.updateUserById(auth.session.sub, {
        password: newPassword,
      });
      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }
    } else {
      const { error: updErr } = await authClient.auth.updateUser({ password: newPassword });
      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 400 });
      }
    }

    await recordAuditLog({
      userId: auth.session.sub,
      action: 'auth.password_changed',
      objectRef: auth.session.sub,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json({ updated: true });
  }

  const localRes = await updateLocalUserPassword({
    userId: auth.session.sub,
    currentPassword,
    newPassword,
  });
  if (!localRes.ok) {
    return NextResponse.json({ error: localRes.error }, { status: 400 });
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'auth.password_changed',
    objectRef: auth.session.sub,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ updated: true });
}
