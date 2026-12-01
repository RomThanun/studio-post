import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  decryptToken,
  encodeBase64Url,
  encryptToken,
  hashAuthorId,
  parseEncryptionKey,
  verifyMetaSignedRequest,
  verifyMetaWebhookSignature,
} from '@/lib/security/crypto';

const TEST_KEY_HEX = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const TEST_KEY_B64 = Buffer.from(TEST_KEY_HEX, 'hex').toString('base64');

describe('lib/security/crypto — AES-256-GCM & Meta HMAC verification', () => {
  it('accepts 32-byte hex and base64 keys and rejects wrong key lengths', () => {
    expect(parseEncryptionKey(TEST_KEY_HEX).length).toBe(32);
    expect(parseEncryptionKey(TEST_KEY_B64).length).toBe(32);
    expect(() => parseEncryptionKey('short-key')).toThrow(/32 bytes/i);
  });

  it('encrypts and decrypts tokens with unique random IVs and AAD binding', () => {
    const rawToken = 'EAAGm0PX4ZCpsBA_sensitive_page_access_token_12345';
    const enc1 = encryptToken(rawToken, { key: TEST_KEY_HEX, aad: 'page-uuid-1' });
    const enc2 = encryptToken(rawToken, { key: TEST_KEY_HEX, aad: 'page-uuid-1' });

    expect(enc1.ciphertext).not.toBe(rawToken);
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.ciphertext).not.toBe(enc2.ciphertext);

    const decrypted = decryptToken(enc1, { key: TEST_KEY_HEX, aad: 'page-uuid-1' });
    expect(decrypted).toBe(rawToken);
  });

  it('throws on tampered ciphertext, auth tag, or wrong AAD', () => {
    const enc = encryptToken('secret_token', { key: TEST_KEY_HEX, aad: 'user-1' });

    // Tamper ciphertext
    const tamperedBytes = Buffer.from(enc.ciphertext, 'base64');
    tamperedBytes[0] = (tamperedBytes[0] ?? 0) ^ 0xff;
    expect(() =>
      decryptToken({ ...enc, ciphertext: tamperedBytes.toString('base64') }, {
        key: TEST_KEY_HEX,
        aad: 'user-1',
      })
    ).toThrow();

    // Wrong AAD
    expect(() => decryptToken(enc, { key: TEST_KEY_HEX, aad: 'user-2' })).toThrow();

    // Tamper auth tag
    const tamperedTag = Buffer.from(enc.tag, 'base64');
    tamperedTag[0] = (tamperedTag[0] ?? 0) ^ 0xff;
    expect(() =>
      decryptToken({ ...enc, tag: tamperedTag.toString('base64') }, {
        key: TEST_KEY_HEX,
        aad: 'user-1',
      })
    ).toThrow();
  });

  it('verifies Meta X-Hub-Signature-256 using HMAC-SHA256 timingSafeEqual', () => {
    const secret = 'meta_app_secret_test_123';
    const body = Buffer.from(JSON.stringify({ object: 'page', entry: [] }), 'utf8');
    const validSig = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

    expect(verifyMetaWebhookSignature(body, validSig, secret)).toBe(true);
    expect(verifyMetaWebhookSignature(Buffer.from('{"tampered":true}'), validSig, secret)).toBe(
      false
    );
    expect(verifyMetaWebhookSignature(body, 'sha256=deadbeef', secret)).toBe(false);
    expect(verifyMetaWebhookSignature(body, null, secret)).toBe(false);
  });

  it('verifies Meta Data Deletion signed_request and rejects forged signatures', () => {
    const secret = 'meta_app_secret_test_123';
    const payload = encodeBase64Url(
      JSON.stringify({ algorithm: 'HMAC-SHA256', user_id: 'fb_999111', issued_at: 1700000000 })
    );
    const sig = encodeBase64Url(crypto.createHmac('sha256', secret).update(payload).digest());
    const signedRequest = `${sig}.${payload}`;

    const verified = verifyMetaSignedRequest<{ user_id: string }>(signedRequest, secret);
    expect(verified?.user_id).toBe('fb_999111');

    expect(verifyMetaSignedRequest(`forgedsig.${payload}`, secret)).toBeNull();
    expect(verifyMetaSignedRequest(signedRequest, 'wrong_secret')).toBeNull();
  });

  it('irreversibly hashes commenter IDs with server salt', () => {
    const h1 = hashAuthorId('1000222333444', 'salt-A');
    const h2 = hashAuthorId('1000222333444', 'salt-A');
    const h3 = hashAuthorId('1000222333444', 'salt-B');
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).not.toContain('1000222333444');
  });
});
