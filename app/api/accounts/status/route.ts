import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { parseEncryptionKey } from '@/lib/security/crypto';
import { getServerEnv, isSupabaseConfigured } from '@/lib/security/env';
import { listUserMetaConnections, listUserPages } from '@/backend/db/repository';
import { isMetaConfigured, REQUIRED_META_SCOPES } from '@/backend/services/meta-graph';

export const runtime = 'nodejs';

/**
 * GET /api/accounts/status
 * Returns strictly non-sensitive readiness booleans and live setup URLs for the
 * dedicated Facebook Account Connection Hub (`/accounts/connect`).
 * NEVER exposes secrets, keys, or tokens.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const env = getServerEnv();
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '') || req.nextUrl.origin;

  let encryptionKeyReady = false;
  try {
    parseEncryptionKey();
    encryptionKeyReady = true;
  } catch {
    encryptionKeyReady = false;
  }

  const [connections, pages] = await Promise.all([
    listUserMetaConnections(auth.session.sub),
    listUserPages(auth.session.sub),
  ]);

  return NextResponse.json({
    metaAppConfigured: isMetaConfigured(),
    encryptionKeyReady,
    supabaseConfigured: isSupabaseConfigured(),
    graphVersion: env.metaGraphVersion,
    requiredScopes: [...REQUIRED_META_SCOPES],
    connectedAccountsCount: connections.length,
    connectedPagesCount: pages.filter((p) => p.status === 'connected').length,
    totalPagesCount: pages.length,
    urls: {
      origin,
      oauthRedirectUri: `${origin}/api/auth/facebook/callback`,
      privacyUrl: `${origin}/privacy`,
      termsUrl: `${origin}/terms`,
      dataDeletionCallbackUrl: `${origin}/api/meta/data-deletion`,
      webhookCallbackUrl: `${origin}/api/webhooks/meta`,
    },
  });
}
