import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateData, validateJsonBody } from '@/lib/security/middleware';
import { publishPostSchema, uuidSchema } from '@/lib/security/validation';
import { executePostPublish } from '@/backend/services/publisher';

export const runtime = 'nodejs';

/**
 * POST /api/posts/:id/publish
 * Verifies post & target page ownership (anti-IDOR), decrypts Page tokens strictly in memory,
 * publishes via Meta Graph API (+ optional First Comment), and records per-page results in `post_targets`.
 * Supports `{ retryFailedOnly: true }` for the UI "Retry Failed" button.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateData(id, uuidSchema);
  if (!idCheck.ok) return idCheck.response;

  const rawText = await req.text();
  let retryFailedOnly = false;
  if (rawText.trim().length > 0) {
    let rawJson: unknown;
    try {
      rawJson = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
    }
    const parsed = validateData(rawJson, publishPostSchema);
    if (!parsed.ok) return parsed.response;
    retryFailedOnly = parsed.data.retryFailedOnly;
  }

  try {
    const result = await executePostPublish({
      userId: auth.session.sub,
      postId: idCheck.data,
      retryFailedOnly,
      ipAddress: getClientIp(req),
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === 'POST_NOT_FOUND_OR_FORBIDDEN') {
      return NextResponse.json(
        { error: 'Post not found or access denied.' },
        { status: 404 }
      );
    }
    if (err instanceof Error && err.message === 'FORBIDDEN_PAGE_OWNERSHIP') {
      return NextResponse.json(
        { error: 'Forbidden: one or more selected pages do not belong to your account.' },
        { status: 403 }
      );
    }
    const msg = err instanceof Error ? err.message : 'Publishing failed.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
