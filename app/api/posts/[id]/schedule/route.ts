import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateData, validateJsonBody } from '@/lib/security/middleware';
import { schedulePostSchema, uuidSchema } from '@/lib/security/validation';
import {
  getPostWithTargetsForUser,
  replacePostTargets,
  updatePostFields,
  updatePostTargetResult,
} from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/posts/:id/schedule
 * Stores scheduled_at strictly in UTC, verifies ownership of post & pages,
 * marks status = 'scheduled' for PostgreSQL `FOR UPDATE SKIP LOCKED` publisher worker.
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

  const bodyCheck = await validateJsonBody(req, schedulePostSchema);
  if (!bodyCheck.ok) return bodyCheck.response;

  const existing = await getPostWithTargetsForUser(auth.session.sub, idCheck.data);
  if (!existing) {
    return NextResponse.json({ error: 'Post not found or access denied.' }, { status: 404 });
  }

  const dt = new Date(bodyCheck.data.scheduledAt);
  if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
    return NextResponse.json(
      { error: 'Scheduled time must be in the future (UTC).' },
      { status: 400 }
    );
  }

  const utcIso = dt.toISOString();

  try {
    if (bodyCheck.data.targetPageIds) {
      await replacePostTargets(
        auth.session.sub,
        existing.id,
        bodyCheck.data.targetPageIds,
        'queued'
      );
    } else {
      for (const target of existing.targets) {
        await updatePostTargetResult(target.id, {
          publish_status: 'queued',
          error_message: null,
        });
      }
    }

    await updatePostFields(existing.id, {
      scheduled_at: utcIso,
      status: 'scheduled',
      retry_count: 0,
      next_retry_at: null,
      locked_at: null,
    });

    await recordAuditLog({
      userId: auth.session.sub,
      action: 'post.scheduled',
      objectRef: existing.id,
      ipAddress: getClientIp(req),
      metadata: { scheduled_at_utc: utcIso },
    });

    const updated = await getPostWithTargetsForUser(auth.session.sub, existing.id);
    return NextResponse.json({ post: updated });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_PAGE_OWNERSHIP') {
      return NextResponse.json(
        { error: 'Forbidden: one or more pages do not belong to your account.' },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: 'Failed to schedule post.' }, { status: 500 });
  }
}
