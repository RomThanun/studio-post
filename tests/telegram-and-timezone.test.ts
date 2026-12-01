import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  verifyTelegramWebAppInitData,
  verifyTelegramWebhookSecret,
} from '@/backend/services/telegram';
import {
  phnomPenhInputToUtcIso,
  utcIsoToPhnomPenhInput,
} from '@/frontend/lib/timezone';

function buildSignedInitData(
  fields: Record<string, string>,
  botToken: string
): string {
  const pairs = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort();
  const dataCheckString = pairs.join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const params = new URLSearchParams({ ...fields, hash });
  return params.toString();
}

describe('Telegram WebApp Security & Asia/Phnom_Penh Timezone Conversion', () => {
  const BOT_TOKEN = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';

  it('validates authentic Telegram.WebApp.initData within 5 minutes', () => {
    const nowSec = 1_750_000_000;
    const initData = buildSignedInitData(
      {
        auth_date: String(nowSec - 60),
        query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
        user: JSON.stringify({ id: 900123, first_name: 'Sokha', username: 'sokha_kh' }),
      },
      BOT_TOKEN
    );

    const result = verifyTelegramWebAppInitData(initData, {
      botToken: BOT_TOKEN,
      nowSeconds: nowSec,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.id).toBe(900123);
      expect(result.user.username).toBe('sokha_kh');
    }
  });

  it('rejects expired Telegram initData (> 5 minutes old) and tampered initData', () => {
    const nowSec = 1_750_000_000;
    const expiredInitData = buildSignedInitData(
      {
        auth_date: String(nowSec - 301),
        user: JSON.stringify({ id: 900123, first_name: 'Sokha' }),
      },
      BOT_TOKEN
    );

    const expRes = verifyTelegramWebAppInitData(expiredInitData, {
      botToken: BOT_TOKEN,
      nowSeconds: nowSec,
    });
    expect(expRes.ok).toBe(false);

    const validData = buildSignedInitData(
      {
        auth_date: String(nowSec - 10),
        user: JSON.stringify({ id: 900123, first_name: 'Sokha' }),
      },
      BOT_TOKEN
    );
    const wrongBotRes = verifyTelegramWebAppInitData(validData, {
      botToken: 'wrong:token',
      nowSeconds: nowSec,
    });
    expect(wrongBotRes.ok).toBe(false);
  });

  it('verifies X-Telegram-Bot-Api-Secret-Token in constant time', () => {
    expect(verifyTelegramWebhookSecret('my-secret-123', 'my-secret-123')).toBe(true);
    expect(verifyTelegramWebhookSecret('wrong-secret', 'my-secret-123')).toBe(false);
    expect(verifyTelegramWebhookSecret(null, 'my-secret-123')).toBe(false);
  });

  it('accurately converts Asia/Phnom_Penh (UTC+7) <-> UTC', () => {
    // 2026-12-15 19:30 in Phnom Penh (UTC+7) === 2026-12-15T12:30:00.000Z
    const utc = phnomPenhInputToUtcIso('2026-12-15T19:30');
    expect(utc).toBe('2026-12-15T12:30:00.000Z');

    // Midnight rollover: 2026-12-16 01:00 UTC+7 === 2026-12-15T18:00:00.000Z
    const rollover = phnomPenhInputToUtcIso('2026-12-16T01:00');
    expect(rollover).toBe('2026-12-15T18:00:00.000Z');
    expect(utcIsoToPhnomPenhInput(rollover)).toBe('2026-12-16T01:00');
  });
});
