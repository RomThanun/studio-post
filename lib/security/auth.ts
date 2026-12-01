import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { encodeBase64Url, decodeBase64Url, safeEqual } from './crypto';
import { getServerEnv } from './env';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: lib/security/auth.ts cannot run in browser bundles.');
}

export const SESSION_COOKIE_NAME = 'cp_session';
export const SB_ACCESS_COOKIE_NAME = 'cp_sb_access';
export const SB_PKCE_COOKIE_NAME = 'cp_sb_pkce';
export const OAUTH_STATE_COOKIE_NAME = 'cp_fb_oauth_state';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const TG_SESSION_TTL_SECONDS = 60 * 60 * 6; // 6 hours scoped Telegram session
export const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes

export interface SessionClaims {
  sub: string; // user_id (UUID matching Supabase auth.users.id & public.users.id)
  email: string | null;
  name: string;
  avatarUrl?: string | null;
  role: 'user' | 'admin';
  scope: 'web' | 'telegram';
  exp: number; // unix timestamp (seconds)
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return safeEqual(derived, keyHex);
}

export function signSessionToken(
  payload: Omit<SessionClaims, 'exp'>,
  ttlSeconds?: number
): string {
  const env = getServerEnv();
  const ttl =
    ttlSeconds ??
    (payload.scope === 'telegram' ? TG_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS);

  const claims: SessionClaims = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttl,
  };

  const encoded = encodeBase64Url(JSON.stringify(claims));
  const sig = crypto
    .createHmac('sha256', env.sessionSecret)
    .update(encoded)
    .digest();

  return `${encoded}.${encodeBase64Url(sig)}`;
}

export function verifySessionToken(token: string | undefined | null): SessionClaims | null {
  if (!token || !token.includes('.')) return null;

  const [encoded, sigPart] = token.split('.');
  if (!encoded || !sigPart) return null;

  const env = getServerEnv();
  const expectedSig = encodeBase64Url(
    crypto.createHmac('sha256', env.sessionSecret).update(encoded).digest()
  );

  if (!safeEqual(sigPart, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(decodeBase64Url(encoded).toString('utf8')) as SessionClaims;
    if (!parsed.sub || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function attachSessionCookie(
  response: NextResponse,
  claims: Omit<SessionClaims, 'exp'>,
  supabaseAccessToken?: string | null
): void {
  const env = getServerEnv();
  const maxAge = claims.scope === 'telegram' ? TG_SESSION_TTL_SECONDS : SESSION_TTL_SECONDS;
  const token = signSessionToken(claims, maxAge);

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });

  if (supabaseAccessToken) {
    response.cookies.set(SB_ACCESS_COOKIE_NAME, supabaseAccessToken, {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge,
    });
  }
}

export function clearSessionCookies(response: NextResponse): void {
  const env = getServerEnv();
  for (const name of [SESSION_COOKIE_NAME, SB_ACCESS_COOKIE_NAME]) {
    response.cookies.set(name, '', {
      httpOnly: true,
      secure: env.isProduction,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }
}

export function attachOAuthStateCookie(response: NextResponse, state: string): void {
  const env = getServerEnv();
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: OAUTH_STATE_TTL_SECONDS,
  });
}

export function clearOAuthStateCookie(response: NextResponse): void {
  const env = getServerEnv();
  response.cookies.set(OAUTH_STATE_COOKIE_NAME, '', {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

/**
 * Resolves the real authenticated session strictly from the signed HttpOnly cookie.
 * No mock or demo fallback user is ever returned.
 */
export async function getAuthenticatedSession(): Promise<SessionClaims | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(rawToken);
}

export async function getSupabaseAccessCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SB_ACCESS_COOKIE_NAME)?.value ?? null;
}

export async function requireAuthenticatedUser(): Promise<
  { ok: true; session: SessionClaims } | { ok: false; response: NextResponse }
> {
  const session = await getAuthenticatedSession();
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'សូមចូលគណនីជាមុនសិន · Authentication required.' },
        { status: 401 }
      ),
    };
  }
  return { ok: true, session };
}
