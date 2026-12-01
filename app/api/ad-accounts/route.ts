import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { decryptToken } from '@/lib/security/crypto';
import { listUserMetaConnections } from '@/backend/db/repository';
import {
  fetchFacebookAdAccounts,
  isMetaConfigured,
  type ManagedAdAccount,
} from '@/backend/services/meta-graph';

export const runtime = 'nodejs';

/**
 * GET /api/ad-accounts
 * Lists the authenticated user's Facebook Ad Accounts for Power Editor (PE)
 * via Meta Graph API `/me/adaccounts` using the encrypted user token.
 */
export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  if (!isMetaConfigured()) {
    return NextResponse.json({ adAccounts: [], metaConfigured: false });
  }

  const connections = await listUserMetaConnections(auth.session.sub);
  if (connections.length === 0) {
    return NextResponse.json({ adAccounts: [], metaConfigured: true });
  }

  const adAccounts: ManagedAdAccount[] = [];
  for (const conn of connections) {
    try {
      const userAccessToken = decryptToken(
        {
          ciphertext: conn.access_token_enc,
          iv: conn.token_iv,
          tag: conn.token_tag,
        },
        { aad: auth.session.sub }
      );
      const list = await fetchFacebookAdAccounts(userAccessToken);
      adAccounts.push(...list);
    } catch {
      // Gracefully skip if ads_read permission wasn't granted
    }
  }

  return NextResponse.json({ adAccounts, metaConfigured: true });
}
