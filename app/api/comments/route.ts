import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { validateJsonBody } from '@/lib/security/middleware';
import { simulateCommentWebhookSchema } from '@/lib/security/validation';
import { getPageForUser, listCommentsForUser } from '@/backend/db/repository';
import { processIncomingCommentEvent } from '@/backend/services/comment-processor';

export const runtime = 'nodejs';

/**
 * GET /api/comments?filter=unmatched|replied|all
 * Returns comments for the authenticated user's Pages (with privacy-safe author_hash only).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const filter = new URL(req.url).searchParams.get('filter') ?? 'all';
  const all = await listCommentsForUser(auth.session.sub);

  const comments =
    filter === 'unmatched'
      ? all.filter((c) => !c.replied_at)
      : filter === 'replied'
        ? all.filter((c) => Boolean(c.replied_at))
        : all;

  return NextResponse.json({ comments });
}

/**
 * POST /api/comments
 * Safe Auto-Reply Sandbox Tester:
 * Evaluates the authenticated user's REAL saved `comment_rules` from PostgreSQL
 * (including banned words, hourly cap, and self-comment guard) WITHOUT calling Meta Graph API.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, simulateCommentWebhookSchema);
  if (!parsed.ok) return parsed.response;

  const page = await getPageForUser(auth.session.sub, parsed.data.pageId);
  if (!page) {
    return NextResponse.json({ error: 'Page not found or access denied.' }, { status: 404 });
  }

  const result = await processIncomingCommentEvent(
    {
      fbPageId: page.page_id,
      commentId: `sandbox_${crypto.randomBytes(6).toString('hex')}`,
      postRef: parsed.data.postRef,
      commenterFbId: parsed.data.commenterId,
      message: parsed.data.message,
    },
    { skipJitterDelay: true, sandboxMode: true }
  );

  return NextResponse.json({ result });
}
