import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp } from '@/lib/security/middleware';
import {
  deleteMetaConnectionsForUser,
  listUserMetaConnections,
  listUserPages,
} from '@/backend/db/repository';
import { toPublicMetaConnection, toPublicPage } from '@/backend/db/types';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * DELETE /api/accounts?connectionId=<optional-uuid>
 * Cleanly disconnects a user's Facebook OAuth connection from the database
 * and wipes stored encrypted Page access tokens.
 */
export async function DELETE(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const connectionId = new URL(req.url).searchParams.get('connectionId') ?? undefined;
  const result = await deleteMetaConnectionsForUser(auth.session.sub, connectionId);

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'oauth.facebook.disconnected',
    objectRef: connectionId ?? 'all',
    ipAddress: getClientIp(req),
    metadata: result,
  });

  const [pages, connections] = await Promise.all([
    listUserPages(auth.session.sub),
    listUserMetaConnections(auth.session.sub),
  ]);

  return NextResponse.json({
    disconnected: true,
    ...result,
    pages: pages.map(toPublicPage),
    metaConnections: connections.map(toPublicMetaConnection),
  });
}
