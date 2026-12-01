/**
 * Server-only environment loader.
 * Never import this file from client components ('use client').
 * Sensitive secrets (META_APP_SECRET, TOKEN_ENCRYPTION_KEY, SUPABASE_SERVICE_ROLE_KEY, BOT_TOKEN, CRON_SECRET)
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

const DEV_FALLBACK_KEY_HEX =
  '4c6f63616c4465764f6e6c794b657933324279746573446f4e6f74557365496e';

const FALLBACK_SESSION_SECRET =
  'studio-post-fallback-session-secret-set-SESSION_SECRET-in-env-32b';

let warnedMissingSessionSecret = false;

export function getServerEnv(): ServerEnv {
  assertServerOnly();

  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';

  // Auto-detect Vercel deployment URL if NEXT_PUBLIC_APP_URL is not explicitly configured
  const vercelUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    vercelUrl ||
    'http://localhost:3000'
  ).replace(/\/+$/, '');

  // Keep tokenEncryptionKey empty in production if unset so non-Meta routes never 500;
  // lib/security/crypto.ts strictly refuses to encrypt/decrypt Meta tokens without a valid 32-byte key.
  const rawKey = process.env.TOKEN_ENCRYPTION_KEY?.trim() || (isProduction ? '' : DEV_FALLBACK_KEY_HEX);

  // Gracefully resolve sessionSecret so Edge middleware & /login never 500 on fresh Vercel deploys
  const explicitSessionSecret = process.env.SESSION_SECRET?.trim() ?? '';
  const derivedFallbackSecret =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    rawKey ||
    FALLBACK_SESSION_SECRET;

  const sessionSecret =
    explicitSessionSecret.length >= 16 ? explicitSessionSecret : derivedFallbackSecret;

  if (isProduction && explicitSessionSecret.length < 32 && !warnedMissingSessionSecret) {
    warnedMissingSessionSecret = true;
    console.warn(
      '[env] SESSION_SECRET is missing or <32 chars in production. Set a strong 32+ char SESSION_SECRET in Vercel Environment Variables.'
    );
  }

  const authorHashSalt =
    process.env.AUTHOR_HASH_SALT?.trim() || sessionSecret;

  const rawOrigins = process.env.CORS_ALLOWED_ORIGINS?.trim() || appUrl;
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
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? '',
    supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '',
    supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'media',
    storageProvider,
    r2Endpoint: process.env.R2_ENDPOINT?.trim() ?? '',
    r2Bucket: process.env.R2_BUCKET?.trim() || 'media',
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID?.trim() ?? '',
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim() ?? '',
    r2PublicBaseUrl: process.env.R2_PUBLIC_BASE_URL?.trim() ?? '',
    metaAppId: process.env.META_APP_ID?.trim() ?? '',
    metaAppSecret: process.env.META_APP_SECRET?.trim() ?? '',
    metaGraphVersion: process.env.META_GRAPH_VERSION?.trim() || 'v22.0',
    metaOAuthRedirectUri:
      process.env.META_OAUTH_REDIRECT_URI?.trim() || `${appUrl}/api/auth/facebook/callback`,
    metaWebhookVerifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN?.trim() ?? '',
    botToken: process.env.BOT_TOKEN?.trim() ?? '',
    telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ?? '',
    cronSecret: process.env.CRON_SECRET?.trim() ?? '',
    redisUrl: process.env.REDIS_URL?.trim() ?? '',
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
