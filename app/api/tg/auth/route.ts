import { NextRequest, NextResponse } from 'next/server';
import {
  attachSessionCookie,
  getAuthenticatedSession,
} from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { telegramInitDataSchema } from '@/lib/security/validation';
import { verifyTelegramWebAppInitData } from '@/backend/services/telegram';
import {
  getTelegramLinkByTgUserId,
  getUserById,
  upsertTelegramLink,
} from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/tg/auth
 * Validates `Telegram.WebApp.initData` via HMAC-SHA256 with BOT_TOKEN and enforces
 * `auth_date` freshness (<= 5 minutes) before issuing a scoped HttpOnly Telegram session.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const parsed = await validateJsonBody(req, telegramInitDataSchema);
  if (!parsed.ok) return parsed.response;

  const verified = verifyTelegramWebAppInitData(parsed.data.initData);
  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: 401 });
  }

  const existingLink = await getTelegramLinkByTgUserId(verified.user.id);
  const currentSession = await getAuthenticatedSession();

  const resolvedUserId = existingLink?.user_id ?? currentSession?.sub;
  if (!resolvedUserId) {
    return NextResponse.json(
      {
        error:
          'គណនី Telegram នេះមិនទាន់ភ្ជាប់ជាមួយ Studio Post នៅឡើយទេ។ សូមចូលគណនីលើគេហទំព័រជាមុនសិន · Please sign in on the web dashboard first.',
      },
      { status: 403 }
    );
  }

  const user = await getUserById(resolvedUserId);
  if (!user) {
    return NextResponse.json(
      {
        error:
          'No Studio Post account is linked to this Telegram user yet. Please sign in on the web dashboard first.',
      },
      { status: 403 }
    );
  }

  await upsertTelegramLink({
    user_id: user.id,
    telegram_user_id: verified.user.id,
    chat_id: verified.user.id,
    username: verified.user.username ?? null,
  });

  await recordAuditLog({
    userId: user.id,
    action: 'telegram.webapp.authenticated',
    objectRef: `tg:${verified.user.id}`,
    ipAddress: getClientIp(req),
    metadata: { username: verified.user.username ?? null },
  });

  const response = NextResponse.json({
    authenticated: true,
    scope: 'telegram',
    user: {
      id: user.id,
      name: user.name,
      plan_status: user.plan_status,
    },
    telegramUser: {
      id: verified.user.id,
      username: verified.user.username,
      first_name: verified.user.first_name,
    },
  });

  attachSessionCookie(response, {
    sub: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatar_url ?? null,
    role: user.role,
    scope: 'telegram',
  });

  return response;
}
