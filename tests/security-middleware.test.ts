import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildSecurityHeaders,
  IpRateLimiter,
  isOriginAllowed,
  validateData,
} from '@/lib/security/middleware';
import { createPostSchema } from '@/lib/security/validation';
import { sanitizeAuditMetadata } from '@/backend/services/audit';

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('Security Middleware, Headers, Rate Limiting & Bundle Secret Audit', () => {
  it('enforces strict CORS allowlist', () => {
    const allowlist = ['https://app.studiopost.app', 'http://localhost:3000'];
    expect(isOriginAllowed('https://app.studiopost.app', allowlist)).toBe(true);
    expect(isOriginAllowed('https://evil-phishing.example', allowlist)).toBe(false);
    expect(isOriginAllowed(null, allowlist)).toBe(true);
  });

  it('builds strict CSP, HSTS, and X-Frame-Options headers (prod strict vs dev HMR)', () => {
    const prodHeaders = buildSecurityHeaders({ isDev: false });
    expect(prodHeaders['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(prodHeaders['Content-Security-Policy']).not.toContain("'unsafe-eval'");
    expect(prodHeaders['X-Frame-Options']).toBe('DENY');
    expect(prodHeaders['Strict-Transport-Security']).toContain('max-age=63072000');

    const devHeaders = buildSecurityHeaders({ isDev: true });
    expect(devHeaders['Content-Security-Policy']).toContain("'unsafe-eval'");
    expect(devHeaders['Content-Security-Policy']).toContain('ws:');

    const tgHeaders = buildSecurityHeaders({ allowTelegramFrame: true, isDev: false });
    expect(tgHeaders['Content-Security-Policy']).toContain('https://web.telegram.org');
    expect(tgHeaders['X-Frame-Options']).toBeUndefined();
  });

  it('enforces sliding-window IP rate limit and returns retryAfterSec', () => {
    const limiter = new IpRateLimiter();
    const cfg = { windowMs: 60_000, maxRequests: 3, keyPrefix: 'test' };
    const t0 = 1_700_000_000_000;

    expect(limiter.check('1.2.3.4', cfg, t0).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', cfg, t0 + 100).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', cfg, t0 + 200).allowed).toBe(true);

    const blocked = limiter.check('1.2.3.4', cfg, t0 + 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);

    // Different IP is unaffected
    expect(limiter.check('5.6.7.8', cfg, t0 + 300).allowed).toBe(true);
    // Original IP recovers after window expires
    expect(limiter.check('1.2.3.4', cfg, t0 + 61_000).allowed).toBe(true);
  });

  it('rejects invalid input via Zod validation helper', () => {
    const res = validateData({ postType: 'invalid_type', targetPageIds: [] }, createPostSchema);
    expect(res.ok).toBe(false);
  });

  it('redacts sensitive token/secret keys in audit log metadata', () => {
    const clean = sanitizeAuditMetadata({
      page_id: 'p1',
      access_token: 'EAAG_SECRET_123',
      nested: { meta_app_secret: 'xyz', safe: 'ok' },
    });
    expect(clean.access_token).toBe('[REDACTED]');
    expect((clean.nested as Record<string, unknown>).meta_app_secret).toBe('[REDACTED]');
    expect((clean.nested as Record<string, unknown>).safe).toBe('ok');
  });

  it('SECURITY AUDIT: ensures no server secrets are exposed via NEXT_PUBLIC_ or client bundles', () => {
    const root = process.cwd();
    const forbiddenPublicSecrets = [
      'NEXT_PUBLIC_META_APP_SECRET',
      'NEXT_PUBLIC_TOKEN_ENCRYPTION_KEY',
      'NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY',
      'NEXT_PUBLIC_BOT_TOKEN',
      'NEXT_PUBLIC_TELEGRAM_WEBHOOK_SECRET',
      'NEXT_PUBLIC_SESSION_SECRET',
      'NEXT_PUBLIC_CRON_SECRET',
    ];
    const serverOnlySecretNames = [
      'META_APP_SECRET',
      'TOKEN_ENCRYPTION_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'BOT_TOKEN',
      'CRON_SECRET',
    ];

    const allSourceFiles = [
      ...walkFiles(path.join(root, 'frontend')),
      ...walkFiles(path.join(root, 'app')),
      ...walkFiles(path.join(root, 'lib')),
      ...walkFiles(path.join(root, 'backend')),
    ];

    for (const file of allSourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const bad of forbiddenPublicSecrets) {
        expect(content, `Forbidden public secret ${bad} found in ${file}`).not.toContain(bad);
      }

      // Check client components never access process.env server secrets or import server crypto
      const isClient =
        file.includes(`${path.sep}frontend${path.sep}`) ||
        content.trimStart().startsWith("'use client'") ||
        content.trimStart().startsWith('"use client"');

      if (isClient) {
        for (const sec of serverOnlySecretNames) {
          expect(content, `Server secret ${sec} referenced in client file ${file}`).not.toContain(
            `process.env.${sec}`
          );
        }
        expect(content, `Server crypto imported in client file ${file}`).not.toContain(
          '@/lib/security/crypto'
        );
      }
    }
  });
});
