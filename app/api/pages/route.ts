import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp } from '@/lib/security/middleware';
import { decryptToken, encryptToken } from '@/lib/security/crypto';
import {
  listUserMetaConnections,
  listUserPages,
  updateMetaConnectionStatus,
  upsertUserPage,
} from '@/backend/db/repository';
import { toPublicMetaConnection, toPublicPage } from '@/backend/db/types';
import { recordAuditLog } from '@/backend/services/audit';
import {
  fetchManagedPages,
  isMetaConfigured,
  MetaGraphError,
} from '@/backend/services/meta-graph';

export const runtime = 'nodejs';

/**
 * GET /api/pages
 * Lists all connected Facebook accounts & Pages owned by the authenticated user.
 * Strictly strips encrypted tokens, IVs, and auth tags.
 */
export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const [pages, connections] = await Promise.all([
    listUserPages(auth.session.sub),
    listUserMetaConnections(auth.session.sub),
  ]);

  return NextResponse.json({
    pages: pages.map(toPublicPage),
    metaConnections: connections.map(toPublicMetaConnection),
    metaConfigured: isMetaConfigured(),
  });
}

/**
 * POST /api/pages
 * Re-syncs managed Facebook Pages from real Meta Graph API `/me/accounts`
 * using the authenticated user's AES-256-GCM encrypted long-lived user token.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const ip = getClientIp(req);

  if (!isMetaConfigured()) {
    return NextResponse.json(
      {
        error:
          'Meta App មិនទាន់បានកំណត់នៅឡើយទេ។ សូមបញ្ចូល META_APP_ID និង META_APP_SECRET ក្នុង .env.local ដើម្បីភ្ជាប់ Facebook។',
        code: 'META_NOT_CONFIGURED',
      },
      { status: 400 }
    );
  }

  const [connections, existingPages] = await Promise.all([
    listUserMetaConnections(auth.session.sub),
    listUserPages(auth.session.sub),
  ]);

  if (connections.length === 0) {
    return NextResponse.json(
      {
        error: 'មិនទាន់មានគណនី Facebook ភ្ជាប់នៅឡើយទេ។ សូមចុច "បន្តជាមួយ Facebook" ជាមុនសិន។',
        redirectUrl: '/api/auth/facebook/start',
      },
      { status: 400 }
    );
  }

  const existingByFbId = new Map(existingPages.map((p) => [p.page_id, p.id]));
  let syncedCount = 0;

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

      const managedPages = await fetchManagedPages(userAccessToken);
      for (const fbPage of managedPages) {
        const pageUuid = existingByFbId.get(fbPage.id) ?? crypto.randomUUID();
        existingByFbId.set(fbPage.id, pageUuid);

        const enc = encryptToken(fbPage.access_token, { aad: pageUuid });
        const canPost =
          !fbPage.tasks ||
          fbPage.tasks.includes('CREATE_CONTENT') ||
          fbPage.tasks.includes('MANAGE');

        await upsertUserPage({
          id: pageUuid,
          user_id: auth.session.sub,
          page_id: fbPage.id,
          name: fbPage.name,
          category: fbPage.category ?? null,
          page_token_enc: enc.ciphertext,
          token_iv: enc.iv,
          token_tag: enc.tag,
          status: canPost ? 'connected' : 'permission_issue',
        });
        syncedCount += 1;
      }
    } catch (err) {
      if (err instanceof MetaGraphError && err.isAuthError) {
        await updateMetaConnectionStatus(conn.id, 'expired');
        return NextResponse.json(
          {
            error:
              'Token Facebook បានផុតកំណត់។ សូមភ្ជាប់គណនី Facebook ឡើងវិញ · Facebook token expired. Please reconnect.',
            redirectUrl: '/api/auth/facebook/start',
          },
          { status: 401 }
        );
      }
      const message = err instanceof Error ? err.message : 'Failed to refresh Facebook Pages.';
      return NextResponse.json({ error: message }, { status: 502 });
    }
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'pages.refreshed',
    objectRef: `synced:${syncedCount}`,
    ipAddress: ip,
    metadata: { synced_count: syncedCount },
  });

  const [updatedPages, updatedConns] = await Promise.all([
    listUserPages(auth.session.sub),
    listUserMetaConnections(auth.session.sub),
  ]);

  return NextResponse.json({
    synced: syncedCount,
    pages: updatedPages.map(toPublicPage),
    metaConnections: updatedConns.map(toPublicMetaConnection),
    metaConfigured: true,
  });
}
