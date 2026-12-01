import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { publishDirectPostSchema } from '@/lib/security/validation';
import { createPostWithTargets } from '@/backend/db/repository';
import { executePostPublish } from '@/backend/services/publisher';

export const runtime = 'nodejs';

/**
 * POST /api/posts/publish
 * Publishes either an existing draft/scheduled post (`{ postId }`) OR creates & publishes
 * a new post immediately (`{ postType, caption, firstComment, linkUrl, mediaIds, targetPageIds, delaySeconds }`)
 * using server-side AES-256-GCM Page token decryption and the real Meta Graph API.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, publishDirectPostSchema);
  if (!parsed.ok) return parsed.response;

  const ip = getClientIp(req);

  try {
    let postId: string;
    let retryFailedOnly = false;
    const delaySeconds = parsed.data.delaySeconds ?? 0;

    if ('postId' in parsed.data) {
      postId = parsed.data.postId;
      retryFailedOnly = parsed.data.retryFailedOnly;
    } else {
      const { postType, caption, firstComment, linkUrl, mediaIds, targetPageIds } = parsed.data;
      if (postType === 'text' && caption.trim().length === 0 && !linkUrl?.trim()) {
        return NextResponse.json(
          { error: 'សូមបញ្ចូលខ្លឹមសារ ឬតំណភ្ជាប់ · Caption or link URL is required.' },
          { status: 400 }
        );
      }

      const created = await createPostWithTargets({
        userId: auth.session.sub,
        postType,
        caption,
        firstComment: firstComment?.trim() ? firstComment.trim() : null,
        linkUrl: linkUrl?.trim() ? linkUrl.trim() : null,
        mediaIds,
        targetPageIds,
        scheduledAt: null,
        status: 'draft',
      });
      postId = created.id;
    }

    const result = await executePostPublish({
      userId: auth.session.sub,
      postId,
      retryFailedOnly,
      delaySeconds,
      ipAddress: ip,
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === 'POST_NOT_FOUND_OR_FORBIDDEN') {
        return NextResponse.json({ error: 'Post not found or access denied.' }, { status: 404 });
      }
      if (err.message === 'FORBIDDEN_PAGE_OWNERSHIP') {
        return NextResponse.json(
          { error: 'Forbidden: one or more target pages do not belong to your account.' },
          { status: 403 }
        );
      }
    }
    const msg = err instanceof Error ? err.message : 'Publishing failed.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
