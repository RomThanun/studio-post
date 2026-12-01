import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateData, validateJsonBody } from '@/lib/security/middleware';
import { updateCommentRuleSchema, uuidSchema } from '@/lib/security/validation';
import { deleteRuleForUser, updateRuleForUser } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateData(id, uuidSchema);
  if (!idCheck.ok) return idCheck.response;

  const bodyCheck = await validateJsonBody(req, updateCommentRuleSchema);
  if (!bodyCheck.ok) return bodyCheck.response;

  const updated = await updateRuleForUser(auth.session.sub, idCheck.data, {
    name: bodyCheck.data.name,
    match_type: bodyCheck.data.matchType,
    keywords_json: bodyCheck.data.keywords,
    reply_text: bodyCheck.data.replyText,
    enabled: bodyCheck.data.enabled,
  });

  if (!updated) {
    return NextResponse.json({ error: 'Rule not found or access denied.' }, { status: 404 });
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'rule.updated',
    objectRef: updated.id,
    ipAddress: getClientIp(req),
    metadata: { enabled: updated.enabled, match_type: updated.match_type },
  });

  return NextResponse.json({ rule: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateData(id, uuidSchema);
  if (!idCheck.ok) return idCheck.response;

  const deleted = await deleteRuleForUser(auth.session.sub, idCheck.data);
  if (!deleted) {
    return NextResponse.json({ error: 'Rule not found or access denied.' }, { status: 404 });
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'rule.deleted',
    objectRef: idCheck.data,
    ipAddress: getClientIp(req),
  });

  return NextResponse.json({ deleted: true });
}
