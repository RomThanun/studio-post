import { NextRequest, NextResponse } from 'next/server';
import {
  sendDirectTelegramReply,
  verifyTelegramWebhookSecret,
} from '@/backend/services/telegram';
import {
  getTelegramLinkByTgUserId,
  listUserPages,
  listUserPosts,
} from '@/backend/db/repository';
import { getServerEnv } from '@/lib/security/env';

export const runtime = 'nodejs';

interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id?: number;
    from?: { id: number; username?: string; first_name?: string };
    chat?: { id: number };
    text?: string;
  };
}

/**
 * POST /api/tg/webhook
 * Verifies `X-Telegram-Bot-Api-Secret-Token` using constant-time comparison before trusting updates.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const secretHeader = req.headers.get('x-telegram-bot-api-secret-token');
  if (!verifyTelegramWebhookSecret(secretHeader)) {
    return NextResponse.json(
      { error: 'Invalid or missing X-Telegram-Bot-Api-Secret-Token header.' },
      { status: 401 }
    );
  }

  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ error: 'Malformed Telegram update JSON.' }, { status: 400 });
  }

  const msg = update.message;
  const chatId = msg?.chat?.id;
  const tgUserId = msg?.from?.id;
  const text = (msg?.text ?? '').trim();

  if (!chatId || !tgUserId) {
    return NextResponse.json({ ok: true });
  }

  const env = getServerEnv();

  if (text.startsWith('/start')) {
    await sendDirectTelegramReply(
      chatId,
      `សួស្តី! Welcome to Studio Post Companion Bot 🇰🇭\n\nOpen the Mini App to manage your Facebook Pages, publish posts, and view alerts:\n${env.appUrl}/tg\n\nCommands:\n/pages — Connected Facebook Pages\n/status — Recent scheduled & published posts`
    );
  } else if (text.startsWith('/pages')) {
    const link = await getTelegramLinkByTgUserId(tgUserId);
    if (!link) {
      await sendDirectTelegramReply(
        chatId,
        `Your Telegram account is not linked yet. Open the Mini App (${env.appUrl}/tg) to verify and connect.`
      );
    } else {
      const pages = await listUserPages(link.user_id);
      const summary =
        pages.length > 0
          ? pages.map((p) => `• ${p.name} [${p.status}]`).join('\n')
          : 'No Facebook Pages connected yet.';
      await sendDirectTelegramReply(chatId, `📘 Your Facebook Pages:\n${summary}`);
    }
  } else if (text.startsWith('/status')) {
    const link = await getTelegramLinkByTgUserId(tgUserId);
    if (!link) {
      await sendDirectTelegramReply(
        chatId,
        `Open ${env.appUrl}/tg to sign in via Telegram WebApp first.`
      );
    } else {
      const posts = await listUserPosts(link.user_id);
      const scheduled = posts.filter((p) => p.status === 'scheduled').length;
      const published = posts.filter((p) => p.status === 'published').length;
      const failed = posts.filter((p) => p.status === 'failed' || p.status === 'partial_failed').length;
      await sendDirectTelegramReply(
        chatId,
        `📊 Studio Post Status:\n• Queued/Scheduled: ${scheduled}\n• Published: ${published}\n• Failed: ${failed}`
      );
    }
  }

  return NextResponse.json({ ok: true });
}
