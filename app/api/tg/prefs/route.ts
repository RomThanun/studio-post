import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { telegramNotifyPrefsSchema } from '@/lib/security/validation';
import { updateTelegramPrefs } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

export async function PATCH(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, telegramNotifyPrefsSchema);
  if (!parsed.ok) return parsed.response;

  const updated = await updateTelegramPrefs(auth.session.sub, {
    notify_published: parsed.data.notifyPublished,
    notify_failed: parsed.data.notifyFailed,
    notify_autoreply: parsed.data.notifyAutoreply,
  });

  if (!updated) {
    return NextResponse.json(
      { error: 'Telegram account is not linked yet.' },
      { status: 404 }
    );
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'telegram.preferences_updated',
    objectRef: updated.id,
    ipAddress: getClientIp(req),
    metadata: {
      notify_published: updated.notify_published,
      notify_failed: updated.notify_failed,
      notify_autoreply: updated.notify_autoreply,
    },
  });

  return NextResponse.json({
    telegram: {
      linked: true,
      username: updated.username,
      notify_published: updated.notify_published,
      notify_failed: updated.notify_failed,
      notify_autoreply: updated.notify_autoreply,
    },
  });
}
