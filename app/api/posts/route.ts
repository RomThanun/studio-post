import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { createPostSchema } from '@/lib/security/validation';
import { createPostWithTargets, listUserPosts } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const posts = await listUserPosts(auth.session.sub);
  return NextResponse.json({ posts });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, createPostSchema);
  if (!parsed.ok) return parsed.response;

  const { postType, caption, firstComment, linkUrl, mediaIds, targetPageIds, scheduledAt } =
    parsed.data;

  if (postType === 'text' && caption.trim().length === 0 && !linkUrl?.trim()) {
    return NextResponse.json(
      { error: 'Text posts require a non-empty caption or link URL.' },
      { status: 400 }
    );
  }

  let normalizedSchedule: string | null = null;
  let initialStatus: 'draft' | 'scheduled' = 'draft';
  if (scheduledAt) {
    const dt = new Date(scheduledAt);
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      return NextResponse.json(
        { error: 'Scheduled time must be a valid future UTC timestamp.' },
        { status: 400 }
      );
    }
    normalizedSchedule = dt.toISOString();
    initialStatus = 'scheduled';
  }

  try {
    const post = await createPostWithTargets({
      userId: auth.session.sub,
      postType,
      caption,
      firstComment: firstComment?.trim() ? firstComment.trim() : null,
      linkUrl: linkUrl?.trim() ? linkUrl.trim() : null,
      mediaIds,
      targetPageIds,
      scheduledAt: normalizedSchedule,
      status: initialStatus,
    });

    await recordAuditLog({
      userId: auth.session.sub,
      action: initialStatus === 'scheduled' ? 'post.scheduled' : 'post.draft_created',
      objectRef: post.id,
      ipAddress: getClientIp(req),
      metadata: {
        post_type: post.post_type,
        target_pages_count: targetPageIds.length,
        scheduled_at: normalizedSchedule,
      },
    });

    return NextResponse.json({ post }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_PAGE_OWNERSHIP') {
      return NextResponse.json(
        { error: 'Forbidden: one or more selected pages do not belong to your account.' },
        { status: 403 }
      );
    }
    const msg = err instanceof Error ? err.message : 'Failed to create post.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
