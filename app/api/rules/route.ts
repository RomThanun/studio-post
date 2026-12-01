import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { createCommentRuleSchema } from '@/lib/security/validation';
import { createRuleForUser, listRulesForUser } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const rules = await listRulesForUser(auth.session.sub);
  return NextResponse.json({ rules });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, createCommentRuleSchema);
  if (!parsed.ok) return parsed.response;

  const rule = await createRuleForUser(auth.session.sub, {
    page_id: parsed.data.pageId,
    name: parsed.data.name,
    match_type: parsed.data.matchType,
    keywords_json: parsed.data.keywords,
    reply_text: parsed.data.replyText,
    enabled: parsed.data.enabled,
  });

  if (!rule) {
    return NextResponse.json(
      { error: 'Forbidden: you do not own the target Facebook Page.' },
      { status: 403 }
    );
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'rule.created',
    objectRef: rule.id,
    ipAddress: getClientIp(req),
    metadata: {
      page_id: rule.page_id,
      match_type: rule.match_type,
      enabled: rule.enabled,
    },
  });

  return NextResponse.json({ rule }, { status: 201 });
}
