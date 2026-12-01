import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateData, validateJsonBody } from '@/lib/security/middleware';
import { updatePageSettingsSchema, uuidSchema } from '@/lib/security/validation';
import {
  disconnectPageForUser,
  getPageForUser,
  updatePageSettingsForUser,
} from '@/backend/db/repository';
import { toPublicPage } from '@/backend/db/types';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * PATCH /api/pages/:id
 * Updates page-level auto-reply anti-spam settings (banned words, max replies/hour).
 * Enforces server-side ownership check (anti-IDOR).
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateData(id, uuidSchema);
  if (!idCheck.ok) return idCheck.response;

  const bodyCheck = await validateJsonBody(req, updatePageSettingsSchema);
  if (!bodyCheck.ok) return bodyCheck.response;

  const updated = await updatePageSettingsForUser(auth.session.sub, idCheck.data, {
    banned_words_json: bodyCheck.data.bannedWords,
    max_replies_per_hour: bodyCheck.data.maxRepliesPerHour,
  });

  if (!updated) {
    return NextResponse.json({ error: 'Page not found or access denied.' }, { status: 404 });
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'page.settings_updated',
    objectRef: updated.id,
    ipAddress: getClientIp(req),
    metadata: {
      banned_words_count: updated.banned_words_json.length,
      max_replies_per_hour: updated.max_replies_per_hour,
    },
  });

  return NextResponse.json({ page: toPublicPage(updated) });
}

/**
 * DELETE /api/pages/:id
 * Cleanly disconnects a Facebook Page by deleting its encrypted token, IV, and auth tag.
 * Enforces server-side user ownership verification.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateData(id, uuidSchema);
  if (!idCheck.ok) return idCheck.response;

  const page = await getPageForUser(auth.session.sub, idCheck.data);
  if (!page) {
    return NextResponse.json({ error: 'Page not found or access denied.' }, { status: 404 });
  }

  const ok = await disconnectPageForUser(auth.session.sub, idCheck.data);
  if (!ok) {
    return NextResponse.json({ error: 'Unable to disconnect Page.' }, { status: 500 });
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'page.disconnected',
    objectRef: page.id,
    ipAddress: getClientIp(req),
    metadata: { page_name: page.name, tokens_wiped: true },
  });

  return NextResponse.json({ disconnected: true, pageId: page.id });
}
