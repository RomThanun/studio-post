import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getServerEnv, isSupabaseConfigured } from '@/lib/security/env';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/db/supabase.ts cannot run in browser bundles.');
}

let cachedAdminClient: SupabaseClient | null = null;

/**
 * Server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * Used for server routes, background workers, and webhooks with explicit user_id ownership guards.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!cachedAdminClient) {
    const env = getServerEnv();
    cachedAdminClient = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedAdminClient;
}

export interface SupabaseAuthStorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

/**
 * Server-side Supabase Auth client using NEXT_PUBLIC_SUPABASE_ANON_KEY
 * for Email/Password login, sign-up, Google OAuth (PKCE), and signOut.
 */
export function createSupabaseAuthClient(
  accessToken?: string | null,
  options?: { storage?: SupabaseAuthStorageAdapter; flowType?: 'pkce' | 'implicit' }
): SupabaseClient | null {
  const env = getServerEnv();
  if (
    !env.supabaseUrl ||
    !env.supabaseAnonKey ||
    env.supabaseUrl.includes('your-project.supabase.co') ||
    env.supabaseAnonKey.includes('your-supabase-anon-key')
  ) {
    return null;
  }

  return createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: Boolean(options?.storage),
      autoRefreshToken: false,
      detectSessionInUrl: false,
      ...(options?.flowType ? { flowType: options.flowType } : {}),
      ...(options?.storage ? { storage: options.storage } : {}),
    },
    ...(accessToken
      ? {
          global: {
            headers: {
              Authorization: `Bearer ${accessToken}`,
            },
          },
        }
      : {}),
  });
}
