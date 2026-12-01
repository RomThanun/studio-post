/**
 * Edge-runtime compatible HMAC-SHA256 session cookie verifier using Web Crypto API.
 * Used exclusively by Next.js root `middleware.ts` to protect dashboard routes
 * without importing Node.js `node:crypto`.
 */

import { getServerEnv } from './env';

export const SESSION_COOKIE_NAME = 'cp_session';

function base64UrlToUint8Array(input: string): Uint8Array<ArrayBuffer> {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const binary = atob(base64 + '='.repeat(padLen));
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function verifyEdgeSessionCookie(token: string | undefined): Promise<boolean> {
  if (!token || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return false;

  try {
    const env = getServerEnv();
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(env.sessionSecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const sigBytes = base64UrlToUint8Array(encodedSig);
    const dataBytes = enc.encode(encodedPayload);
    const valid = await crypto.subtle.verify('HMAC', key, sigBytes, dataBytes);
    if (!valid) return false;

    const jsonBytes = base64UrlToUint8Array(encodedPayload);
    const claims = JSON.parse(new TextDecoder().decode(jsonBytes)) as {
      sub?: string;
      exp?: number;
    };
    if (!claims.sub || typeof claims.exp !== 'number') return false;
    return claims.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}
