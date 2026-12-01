import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateData, validateJsonBody } from '@/lib/security/middleware';
import { updatePostSchema, uuidSchema } from '@/lib/security/validation';
import {
  deletePostForUser,
  getPageForUser,
  getPostWithTargetsForUser,
  replacePostTargets,
  updatePostFields,
} from '@/backend/db/repository';
import { decryptToken } from '@/lib/security/crypto';
import { deleteFacebookPost, isMetaConfigured } from '@/backend/services/meta-graph';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const idCheck = validateData(id, uuidSchema);
  if (!idCheck.ok) return idCheck.response;

  const post = await getPostWithTargetsForUser(auth.session.sub, idCheck.data);
  if (!post) {
    return NextResponse.json({ error: 'Post not found or access denied.' }, { status: 404 });
  }

  return NextResponse.json({ post });
}

/**
 * PATCH /api/posts/:id
 * Allows authenticated owner to Edit, Pause, Resume, or Cancel a scheduled/draft post before execution.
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

  const bodyCheck = await validateJsonBody(req, updatePostSchema);
  if (!bodyCheck.ok) return bodyCheck.response;

  const existing = await getPostWithTargetsForUser(auth.session.sub, idCheck.data);
  if (!existing) {
    return NextResponse.json({ error: 'Post not found or access denied.' }, { status: 404 });
  }

  if (existing.status === 'published' || existing.status === 'processing') {
    return NextResponse.json(
      { error: `Cannot modify post in status "${existing.status}".` },
      { status: 409 }
    );
  }

  const { action, caption, firstComment, scheduledAt, targetPageIds } = bodyCheck.data;

  try {
    if (action === 'pause') {
      await updatePostFields(existing.id, { status: 'paused', locked_at: null });
    } else if (action === 'cancel') {
      await updatePostFields(existing.id, { status: 'cancelled', locked_at: null });
    } else if (action === 'resume') {
      const targetTime = scheduledAt ? new Date(scheduledAt) : existing.scheduled_at ? new Date(existing.scheduled_at) : null;
      if (!targetTime || Number.isNaN(targetTime.getTime()) || targetTime.getTime() <= Date.now()) {
        return NextResponse.json(
          { error: 'Please provide a future schedule time to resume this post.' },
          { status: 400 }
        );
      }
      await updatePostFields(existing.id, {
        status: 'scheduled',
        scheduled_at: targetTime.toISOString(),
        next_retry_at: null,
        locked_at: null,
      });
    } else {
      const updates: Parameters<typeof updatePostFields>[1] = {};
      if (caption !== undefined) updates.caption = caption;
      if (firstComment !== undefined) updates.first_comment = firstComment;
      if (scheduledAt !== undefined) {
        if (scheduledAt === null) {
          updates.scheduled_at = null;
          updates.status = 'draft';
        } else {
          const dt = new Date(scheduledAt);
          if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
            return NextResponse.json(
              { error: 'Scheduled time must be in the future.' },
              { status: 400 }
            );
          }
          updates.scheduled_at = dt.toISOString();
          if (existing.status === 'draft' || existing.status === 'paused') {
            updates.status = 'scheduled';
          }
        }
      }
      await updatePostFields(existing.id, updates);

      if (targetPageIds) {
        await replacePostTargets(
          auth.session.sub,
          existing.id,
          targetPageIds,
          updates.status === 'scheduled' || existing.status === 'scheduled' ? 'queued' : 'pending'
        );
      }
    }

    await recordAuditLog({
      userId: auth.session.sub,
      action: `post.${action}`,
      objectRef: existing.id,
      ipAddress: getClientIp(req),
    });

    const updated = await getPostWithTargetsForUser(auth.session.sub, existing.id);
    return NextResponse.json({ post: updated });
  } catch (err) {
    if (err instanceof Error && err.message === 'FORBIDDEN_PAGE_OWNERSHIP') {
      return NextResponse.json(
        { error: 'Forbidden: target page does not belong to your account.' },
        { status: 403 }
      );
    }
    return NextResponse.json({ error: 'Failed to update post.' }, { status: 500 });
  }
}

/**
 * DELETE /api/posts/:id
 * Deletes a post owned by the authenticated user. If published on Facebook and Meta is configured,
 * also attempts `DELETE /{external-post-id}` on Meta Graph API before removing from PostgreSQL.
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

  const existing = await getPostWithTargetsForUser(auth.session.sub, idCheck.data);
  if (!existing) {
    return NextResponse.json({ error: 'Post not found or access denied.' }, { status: 404 });
  }

  let deletedOnFacebook = 0;
  if (isMetaConfigured()) {
    for (const target of existing.targets) {
      if (!target.external_post_id) continue;
      const page = await getPageForUser(auth.session.sub, target.page_id);
      if (!page?.page_token_enc || !page.token_iv || !page.token_tag) continue;
      try {
        const pageAccessToken = decryptToken(
          {
            ciphertext: page.page_token_enc,
            iv: page.token_iv,
            tag: page.token_tag,
          },
          { aad: page.id }
        );
        await deleteFacebookPost({
          externalPostId: target.external_post_id,
          pageAccessToken,
        });
        deletedOnFacebook += 1;
      } catch {
        // Proceed with removing local record even if post was already removed on Facebook
      }
    }
  }

  const deleted = await deletePostForUser(auth.session.sub, existing.id);
  if (!deleted) {
    return NextResponse.json({ error: 'Post not found or access denied.' }, { status: 404 });
  }

  await recordAuditLog({
    userId: auth.session.sub,
    action: 'post.deleted',
    objectRef: existing.id,
    ipAddress: getClientIp(req),
    metadata: { deleted_on_facebook: deletedOnFacebook },
  });

  return NextResponse.json({ deleted: true, deletedOnFacebook });
}
