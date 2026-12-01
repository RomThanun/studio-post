import crypto from 'node:crypto';
import { getServerEnv } from './env';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: lib/security/crypto.ts cannot run in browser bundles.');
}

const ALGORITHM = 'aes-256-gcm' as const;
const KEY_LENGTH_BYTES = 32; // 256-bit key
const IV_LENGTH_BYTES = 12; // NIST SP 800-38D recommended 96-bit nonce for GCM
const AUTH_TAG_LENGTH_BYTES = 16; // 128-bit authentication tag

export interface EncryptedTokenPayload {
  /** Base64-encoded ciphertext */
  ciphertext: string;
  /** Base64-encoded 12-byte random IV (nonce) */
  iv: string;
  /** Base64-encoded 16-byte GCM authentication tag */
  tag: string;
}

/**
 * Parses and validates the 32-byte AES-256-GCM key from TOKEN_ENCRYPTION_KEY.
 * Supports 64-char hex or base64 encoding resolving to exactly 32 bytes.
 */
export function parseEncryptionKey(rawKey?: string): Buffer {
  const keyMaterial = (rawKey ?? getServerEnv().tokenEncryptionKey).trim();
  if (!keyMaterial) {
    throw new Error('TOKEN_ENCRYPTION_KEY is required and cannot be empty.');
  }

  let keyBuf: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(keyMaterial)) {
    keyBuf = Buffer.from(keyMaterial, 'hex');
  } else {
    keyBuf = Buffer.from(keyMaterial, 'base64');
  }

  if (keyBuf.length !== KEY_LENGTH_BYTES) {
    throw new Error(
      `TOKEN_ENCRYPTION_KEY must decode to exactly ${KEY_LENGTH_BYTES} bytes (got ${keyBuf.length} bytes). ` +
        'Provide a 64-character hex string or a 44-character base64 string.'
    );
  }

  return keyBuf;
}

/**
 * Encrypts a sensitive token (Meta User or Page Access Token) with AES-256-GCM.
 * Generates a fresh cryptographically random 12-byte IV on every call.
 * Optional AAD (Additional Authenticated Data, e.g. user_id or page_id) binds the ciphertext to its context.
 */
export function encryptToken(
  plaintext: string,
  options?: { key?: string; aad?: string }
): EncryptedTokenPayload {
  if (!plaintext || typeof plaintext !== 'string') {
    throw new Error('Cannot encrypt empty or non-string token.');
  }

  const key = parseEncryptionKey(options?.key);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  if (options?.aad) {
    cipher.setAAD(Buffer.from(options.aad, 'utf8'));
  }

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted token in memory.
 * Throws immediately if the ciphertext, IV, auth tag, or AAD has been tampered with.
 */
export function decryptToken(
  payload: EncryptedTokenPayload,
  options?: { key?: string; aad?: string }
): string {
  if (!payload.ciphertext || !payload.iv || !payload.tag) {
    throw new Error('Encrypted token payload is incomplete (missing ciphertext, iv, or tag).');
  }

  const key = parseEncryptionKey(options?.key);
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');

  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error(`Invalid IV length: expected ${IV_LENGTH_BYTES} bytes.`);
  }
  if (tag.length !== AUTH_TAG_LENGTH_BYTES) {
    throw new Error(`Invalid authentication tag length: expected ${AUTH_TAG_LENGTH_BYTES} bytes.`);
  }

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  if (options?.aad) {
    decipher.setAAD(Buffer.from(options.aad, 'utf8'));
  }

  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Constant-time string comparison using crypto.timingSafeEqual.
 * Prevents timing side-channel attacks when comparing secrets, tokens, or signatures.
 */
export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Perform dummy comparison to keep timing uniform before returning false
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Meta X-Hub-Signature-256 header against raw request bytes using HMAC-SHA256 + timingSafeEqual.
 */
export function verifyMetaWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | null | undefined,
  appSecret?: string
): boolean {
  const secret = appSecret ?? getServerEnv().metaAppSecret;
  if (!secret || !signatureHeader) {
    return false;
  }

  if (!signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const providedHex = signatureHeader.slice('sha256='.length).trim();
  if (!/^[0-9a-fA-F]{64}$/.test(providedHex)) {
    return false;
  }

  const expectedHex = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');

  const providedBuf = Buffer.from(providedHex, 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Verifies Meta's signed_request (used by Data Deletion Callback).
 * Format: base64url(HMAC-SHA256(encoded_payload, app_secret)).base64url(JSON_payload)
 */
export function verifyMetaSignedRequest<T extends Record<string, unknown>>(
  signedRequest: string,
  appSecret?: string
): T | null {
  const secret = appSecret ?? getServerEnv().metaAppSecret;
  if (!secret || !signedRequest || !signedRequest.includes('.')) {
    return null;
  }

  const parts = signedRequest.split('.');
  if (parts.length !== 2) {
    return null;
  }

  const [encodedSig, encodedPayload] = parts;
  if (!encodedSig || !encodedPayload) {
    return null;
  }

  const providedSig = decodeBase64Url(encodedSig);
  const expectedSig = crypto.createHmac('sha256', secret).update(encodedPayload).digest();

  if (providedSig.length !== expectedSig.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const jsonStr = decodeBase64Url(encodedPayload).toString('utf8');
    const parsed = JSON.parse(jsonStr) as T & { algorithm?: string };
    if (parsed.algorithm && parsed.algorithm.toUpperCase() !== 'HMAC-SHA256') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function decodeBase64Url(input: string): Buffer {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  return Buffer.from(base64 + '='.repeat(padLen), 'base64');
}

export function encodeBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Privacy-preserving irreversible hash of a Facebook commenter/user ID.
 * Uses keyed HMAC-SHA256 with a server-side salt so raw IDs are never stored in `comments`.
 */
export function hashAuthorId(rawAuthorId: string, salt?: string): string {
  const key = salt ?? getServerEnv().authorHashSalt;
  return crypto
    .createHmac('sha256', key)
    .update(rawAuthorId.trim())
    .digest('hex')
    .slice(0, 32);
}

/**
 * Generates a cryptographically strong random hex token (e.g. OAuth CSRF state, confirmation codes).
 */
export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}
