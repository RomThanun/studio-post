/**
 * Server-only environment loader.
 * Never import this file from client components ('use client').
 * Sensitive secrets (META_APP_SECRET, TOKEN_ENCRYPTION_KEY, SUPABASE_SERVICE_ROLE_KEY, BOT_TOKEN)
 * MUST never be prefixed with NEXT_PUBLIC_.
 */

function assertServerOnly(): void {
  if (typeof window !== 'undefined') {
    throw new Error('SECURITY VIOLATION: lib/security/env.ts was imported in a browser bundle.');
  }
}

assertServerOnly();

export interface ServerEnv {
  nodeEnv: string;
  isProduction: boolean;
  appUrl: string;
  tokenEncryptionKey: string;
  sessionSecret: string;
  authorHashSalt: string;
  corsAllowedOrigins: string[];
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  supabaseStorageBucket: string;
  storageProvider: 'supabase' | 'r2' | 'local';
  r2Endpoint: string;
  r2Bucket: string;
  r2AccessKeyId: string;
  r2SecretAccessKey: string;
  r2PublicBaseUrl: string;
  metaAppId: string;
  metaAppSecret: string;
  metaGraphVersion: string;
  metaOAuthRedirectUri: string;
  metaWebhookVerifyToken: string;
  botToken: string;
  telegramWebhookSecret: string;
  cronSecret: string;
  redisUrl: string;
}

// Development-only deterministic fallback key so local dev/demo works out of the box.
// In production, missing TOKEN_ENCRYPTION_KEY or SESSION_SECRET will ALWAYS throw.
const DEV_FALLBACK_KEY_HEX =
  '4c6f63616c4465764f6e6c794b657933324279746573446f4e6f74557365496e';

export function getServerEnv(): ServerEnv {
  assertServerOnly();

  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

  const rawKey = process.env.TOKEN_ENCRYPTION_KEY ?? (isProduction ? '' : DEV_FALLBACK_KEY_HEX);
  if (isProduction && !rawKey) {
    throw new Error('FATAL: TOKEN_ENCRYPTION_KEY must be set in production.');
  }

  const sessionSecret =
    process.env.SESSION_SECRET ??
    (isProduction ? '' : 'dev-only-session-secret-change-me-in-production-32bytes');
  if (isProduction && sessionSecret.length < 32) {
    throw new Error('FATAL: SESSION_SECRET must be at least 32 characters in production.');
  }

  const authorHashSalt =
    process.env.AUTHOR_HASH_SALT ??
    (isProduction ? sessionSecret : 'dev-only-author-hash-salt-change-in-production');

  const rawOrigins = process.env.CORS_ALLOWED_ORIGINS ?? appUrl;
  const corsAllowedOrigins = rawOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter((o) => o.length > 0 && o !== '*'); // Never allow wildcard origin

  const storageProviderRaw = (process.env.STORAGE_PROVIDER ?? 'supabase').toLowerCase();
  const storageProvider: 'supabase' | 'r2' | 'local' =
    storageProviderRaw === 'r2' || storageProviderRaw === 'local'
      ? storageProviderRaw
      : 'supabase';

  return {
    nodeEnv,
    isProduction,
    appUrl,
    tokenEncryptionKey: rawKey,
    sessionSecret,
    authorHashSalt,
    corsAllowedOrigins: corsAllowedOrigins.length > 0 ? corsAllowedOrigins : [appUrl],
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
    supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET ?? 'media',
    storageProvider,
    r2Endpoint: process.env.R2_ENDPOINT ?? '',
    r2Bucket: process.env.R2_BUCKET ?? 'media',
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
    r2PublicBaseUrl: process.env.R2_PUBLIC_BASE_URL ?? '',
    metaAppId: process.env.META_APP_ID ?? '',
    metaAppSecret: process.env.META_APP_SECRET ?? '',
    metaGraphVersion: process.env.META_GRAPH_VERSION ?? 'v22.0',
    metaOAuthRedirectUri:
      process.env.META_OAUTH_REDIRECT_URI ?? `${appUrl}/api/auth/facebook/callback`,
    metaWebhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN ?? '',
    botToken: process.env.BOT_TOKEN ?? '',
    telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET ?? '',
    cronSecret: process.env.CRON_SECRET ?? '',
    redisUrl: process.env.REDIS_URL ?? '',
  };
}

export function isSupabaseConfigured(): boolean {
  const env = getServerEnv();
  return (
    Boolean(env.supabaseUrl) &&
    Boolean(env.supabaseServiceRoleKey) &&
    !env.supabaseUrl.includes('your-project.supabase.co') &&
    !env.supabaseServiceRoleKey.includes('your-supabase-service-role-key')
  );
}
