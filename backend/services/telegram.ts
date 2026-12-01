import crypto from 'node:crypto';
import { getServerEnv } from '@/lib/security/env';
import { safeEqual } from '@/lib/security/crypto';
import { getTelegramLinkForUser } from '@/backend/db/repository';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/services/telegram.ts cannot run in browser bundles.');
}

const MAX_INIT_DATA_AGE_SECONDS = 5 * 60; // Strictly 5 minutes per security spec

export interface VerifiedTelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface VerifiedInitDataResult {
  ok: true;
  user: VerifiedTelegramUser;
  authDate: number;
  queryId?: string;
}

export interface InvalidInitDataResult {
  ok: false;
  error: string;
}

/**
 * Verifies Telegram.WebApp.initData per official Telegram WebApp security spec:
 * 1. Compute secret_key = HMAC-SHA256("WebAppData", BOT_TOKEN)
 * 2. Sort all key=value pairs except `hash`, join with "\n"
 * 3. Compare HMAC-SHA256(secret_key, data_check_string) with provided `hash` using timingSafeEqual
 * 4. Verify `auth_date` is within 5 minutes (300s) to block replay attacks
 */
export function verifyTelegramWebAppInitData(
  initDataRaw: string,
  options?: { botToken?: string; nowSeconds?: number }
): VerifiedInitDataResult | InvalidInitDataResult {
  const botToken = options?.botToken ?? getServerEnv().botToken;
  if (!botToken) {
    return { ok: false, error: 'Telegram BOT_TOKEN is not configured on the server.' };
  }

  const params = new URLSearchParams(initDataRaw);
  const providedHash = params.get('hash');
  if (!providedHash || !/^[0-9a-fA-F]{64}$/.test(providedHash)) {
    return { ok: false, error: 'Missing or malformed Telegram initData hash.' };
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number.parseInt(authDateRaw, 10) : NaN;
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: 'Invalid auth_date in Telegram initData.' };
  }

  const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const ageSec = nowSec - authDate;
  if (ageSec > MAX_INIT_DATA_AGE_SECONDS || ageSec < -60) {
    return {
      ok: false,
      error: 'Telegram initData expired (auth_date must be within 5 minutes).',
    };
  }

  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      pairs.push(`${key}=${value}`);
    }
  });
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expectedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  if (!safeEqual(providedHash.toLowerCase(), expectedHash.toLowerCase())) {
    return { ok: false, error: 'Telegram initData signature verification failed.' };
  }

  const userJson = params.get('user');
  if (!userJson) {
    return { ok: false, error: 'Missing user payload in Telegram initData.' };
  }

  try {
    const user = JSON.parse(userJson) as VerifiedTelegramUser;
    if (typeof user.id !== 'number') {
      return { ok: false, error: 'Invalid Telegram user ID.' };
    }
    return {
      ok: true,
      user,
      authDate,
      queryId: params.get('query_id') ?? undefined,
    };
  } catch {
    return { ok: false, error: 'Failed to parse user JSON in Telegram initData.' };
  }
}

/**
 * Verifies Telegram Bot Webhook `X-Telegram-Bot-Api-Secret-Token` header in constant time.
 */
export function verifyTelegramWebhookSecret(
  headerValue: string | null | undefined,
  expectedSecret?: string
): boolean {
  const secret = expectedSecret ?? getServerEnv().telegramWebhookSecret;
  if (!secret || !headerValue) return false;
  return safeEqual(headerValue, secret);
}

export type TelegramAlertEvent = 'post_published' | 'post_failed' | 'autoreply_triggered';

/**
 * Sends a notification message via Telegram Bot API if the user linked Telegram
 * and enabled the corresponding alert preference.
 */
export async function sendTelegramAlert(params: {
  userId: string;
  event: TelegramAlertEvent;
  title: string;
  body: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const link = await getTelegramLinkForUser(params.userId);
  if (!link) {
    return { sent: false, reason: 'no_telegram_link' };
  }

  if (params.event === 'post_published' && !link.notify_published) {
    return { sent: false, reason: 'muted' };
  }
  if (params.event === 'post_failed' && !link.notify_failed) {
    return { sent: false, reason: 'muted' };
  }
  if (params.event === 'autoreply_triggered' && !link.notify_autoreply) {
    return { sent: false, reason: 'muted' };
  }

  const env = getServerEnv();
  if (!env.botToken || env.botToken.includes('replace-with-botfather-token')) {
    return { sent: false, reason: 'bot_token_not_configured' };
  }

  const icon =
    params.event === 'post_published'
      ? '✅'
      : params.event === 'post_failed'
        ? '❌'
        : '💬';

  const text = `${icon} ${params.title}\n\n${params.body}`;

  try {
    const res = await fetch(`https://api.telegram.org/bot${env.botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: link.chat_id,
        text,
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) {
      return { sent: false, reason: `telegram_http_${res.status}` };
    }
    return { sent: true };
  } catch {
    return { sent: false, reason: 'network_error' };
  }
}

export async function sendDirectTelegramReply(chatId: number, text: string): Promise<void> {
  const env = getServerEnv();
  if (!env.botToken || env.botToken.includes('replace-with-botfather-token')) {
    return;
  }
  await fetch(`https://api.telegram.org/bot${env.botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  }).catch(() => undefined);
}
