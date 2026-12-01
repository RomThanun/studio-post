import { NextRequest, NextResponse } from 'next/server';
import { ZodError, type z, type ZodTypeAny } from 'zod';
import { getServerEnv } from './env';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: lib/security/middleware.ts cannot run in browser bundles.');
}

// ---------------------------------------------------------------------------
// 1. Security Headers (CSP, X-Frame-Options, HSTS, etc.)
// ---------------------------------------------------------------------------

export function buildSecurityHeaders(options?: {
  allowTelegramFrame?: boolean;
  isDev?: boolean;
}): Record<string, string> {
  const allowTg = options?.allowTelegramFrame ?? false;
  const isDev = options?.isDev ?? process.env.NODE_ENV === 'development';

  const frameAncestors = allowTg
    ? "frame-ancestors 'self' https://web.telegram.org https://*.telegram.org"
    : "frame-ancestors 'none'";

  const scriptSources = ["'self'", "'unsafe-inline'"];
  // Next.js `next dev` webpack / React Fast Refresh requires 'unsafe-eval' in development ONLY.
  // Production builds strictly omit 'unsafe-eval'.
  if (isDev) {
    scriptSources.push("'unsafe-eval'");
  }
  if (allowTg) {
    scriptSources.push('https://telegram.org');
  }

  const connectSources = ["'self'", 'https://*.supabase.co', 'https://graph.facebook.com'];
  if (isDev) {
    connectSources.push('ws:', 'wss:');
  }

  const cspDirectives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    `connect-src ${connectSources.join(' ')}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestors,
  ].join('; ');

  const headers: Record<string, string> = {
    'Content-Security-Policy': cspDirectives,
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    'X-DNS-Prefetch-Control': 'off',
  };

  if (!allowTg) {
    headers['X-Frame-Options'] = 'DENY';
  }

  return headers;
}

export function applySecurityHeaders(
  response: NextResponse,
  options?: { allowTelegramFrame?: boolean; isDev?: boolean }
): NextResponse {
  const headers = buildSecurityHeaders(options);
  for (const [key, value] of Object.entries(headers)) {
    response.headers.set(key, value);
  }
  return response;
}

// ---------------------------------------------------------------------------
// 2. Strict CORS Allowlist
// ---------------------------------------------------------------------------

export function isOriginAllowed(origin: string | null, allowlist?: string[]): boolean {
  if (!origin) return true; // Same-origin or server-to-server requests without Origin header
  const normalized = origin.trim().replace(/\/+$/, '');
  const list = allowlist ?? getServerEnv().corsAllowedOrigins;
  return list.includes(normalized);
}

export function applyCorsHeaders(
  response: NextResponse,
  origin: string | null,
  allowlist?: string[]
): NextResponse {
  if (origin && isOriginAllowed(origin, allowlist)) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    response.headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With, X-Telegram-Init-Data'
    );
    response.headers.set('Vary', 'Origin');
  }
  return response;
}

export function handleCorsPreflight(req: NextRequest, allowlist?: string[]): NextResponse {
  const origin = req.headers.get('origin');
  if (origin && !isOriginAllowed(origin, allowlist)) {
    return NextResponse.json(
      { error: 'Origin not allowed by CORS policy' },
      { status: 403 }
    );
  }
  const res = new NextResponse(null, { status: 204 });
  applyCorsHeaders(res, origin, allowlist);
  applySecurityHeaders(res);
  return res;
}

// ---------------------------------------------------------------------------
// 3. IP Rate Limiter (Sliding Window with Bounded Memory Cleanup)
// ---------------------------------------------------------------------------

interface RateBucket {
  timestamps: number[];
  lastSeen: number;
}

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec: number;
}

const MAX_TRACKED_KEYS = 10_000;

export class IpRateLimiter {
  private readonly buckets = new Map<string, RateBucket>();

  check(key: string, config: RateLimitConfig, now = Date.now()): RateLimitResult {
    const fullKey = `${config.keyPrefix ?? 'global'}:${key}`;
    const windowStart = now - config.windowMs;

    let bucket = this.buckets.get(fullKey);
    if (!bucket) {
      if (this.buckets.size >= MAX_TRACKED_KEYS) {
        this.evictStale(now, config.windowMs);
      }
      bucket = { timestamps: [], lastSeen: now };
      this.buckets.set(fullKey, bucket);
    }

    // Prune timestamps outside the sliding window
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > windowStart);
    bucket.lastSeen = now;

    if (bucket.timestamps.length >= config.maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const resetAtMs = oldest + config.windowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
      return {
        allowed: false,
        limit: config.maxRequests,
        remaining: 0,
        resetAtMs,
        retryAfterSec,
      };
    }

    bucket.timestamps.push(now);
    const remaining = Math.max(0, config.maxRequests - bucket.timestamps.length);
    const oldest = bucket.timestamps[0] ?? now;

    return {
      allowed: true,
      limit: config.maxRequests,
      remaining,
      resetAtMs: oldest + config.windowMs,
      retryAfterSec: 0,
    };
  }

  private evictStale(now: number, windowMs: number): void {
    const cutoff = now - windowMs;
    for (const [k, b] of this.buckets.entries()) {
      if (b.lastSeen < cutoff) {
        this.buckets.delete(k);
      }
    }
    // Hard cap fallback: remove oldest inserted keys if still full
    if (this.buckets.size >= MAX_TRACKED_KEYS) {
      let removed = 0;
      for (const k of this.buckets.keys()) {
        this.buckets.delete(k);
        removed += 1;
        if (removed >= 1000) break;
      }
    }
  }

  reset(): void {
    this.buckets.clear();
  }
}

// Singleton limiter across server workers/handlers
const globalForLimiter = globalThis as unknown as { __cambopostRateLimiter?: IpRateLimiter };
export const ipRateLimiter =
  globalForLimiter.__cambopostRateLimiter ?? new IpRateLimiter();
if (!globalForLimiter.__cambopostRateLimiter) {
  globalForLimiter.__cambopostRateLimiter = ipRateLimiter;
}

export function getClientIp(req: Request | NextRequest): string {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const first = xff.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  return '127.0.0.1';
}

export function enforceRateLimit(
  req: NextRequest,
  config: RateLimitConfig
): NextResponse | null {
  const ip = getClientIp(req);
  const result = ipRateLimiter.check(ip, config);

  if (!result.allowed) {
    const res = NextResponse.json(
      {
        error: 'Too many requests. Please slow down and try again later.',
        retryAfterSec: result.retryAfterSec,
      },
      { status: 429 }
    );
    res.headers.set('Retry-After', String(result.retryAfterSec));
    res.headers.set('X-RateLimit-Limit', String(result.limit));
    res.headers.set('X-RateLimit-Remaining', '0');
    res.headers.set('X-RateLimit-Reset', String(Math.ceil(result.resetAtMs / 1000)));
    return applySecurityHeaders(res);
  }

  return null;
}

// ---------------------------------------------------------------------------
// 4. Zod Input Validation Helpers
// ---------------------------------------------------------------------------

export type ValidationSuccess<T> = { ok: true; data: T };
export type ValidationFailure = { ok: false; response: NextResponse };

export async function validateJsonBody<S extends ZodTypeAny>(
  req: Request,
  schema: S
): Promise<ValidationSuccess<z.infer<S>> | ValidationFailure> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Invalid JSON request body.' },
        { status: 400 }
      ),
    };
  }

  return validateData(raw, schema);
}

export function validateQueryParams<S extends ZodTypeAny>(
  url: URL,
  schema: S
): ValidationSuccess<z.infer<S>> | ValidationFailure {
  const raw: Record<string, string> = {};
  url.searchParams.forEach((val, key) => {
    raw[key] = val;
  });
  return validateData(raw, schema);
}

export function validateData<S extends ZodTypeAny>(
  input: unknown,
  schema: S
): ValidationSuccess<z.infer<S>> | ValidationFailure {
  const result = schema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: 'Validation failed',
          details: formatZodErrors(result.error),
        },
        { status: 400 }
      ),
    };
  }
  return { ok: true, data: result.data as z.infer<S> };
}

function formatZodErrors(err: ZodError): Array<{ field: string; message: string }> {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}
