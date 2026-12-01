import {
  getPageForUser,
  getPostWithTargetsForUser,
  getUserMediaByIds,
  updatePageStatus,
  updatePostFields,
  updatePostTargetResult,
} from '@/backend/db/repository';
import type { PageRow, PostWithTargets } from '@/backend/db/types';
import { decryptToken } from '@/lib/security/crypto';
import {
  isMetaConfigured,
  MetaGraphError,
  postFacebookComment,
  publishToFacebookPage,
} from './meta-graph';
import { recordAuditLog } from './audit';
import { sendTelegramAlert } from './telegram';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/services/publisher.ts cannot run in browser bundles.');
}

export interface TargetPublishOutcome {
  targetId: string;
  pageId: string;
  pageName: string;
  status: 'published' | 'failed';
  externalPostId?: string | null;
  firstCommentId?: string | null;
  errorMessage?: string | null;
  retryable?: boolean;
}

export interface PublishExecutionResult {
  post: PostWithTargets;
  outcomes: TargetPublishOutcome[];
  hasRetryableFailure: boolean;
  publishedCount: number;
  failedCount: number;
}

function decryptPageTokenInMemory(page: PageRow): string {
  if (!page.page_token_enc || !page.token_iv || !page.token_tag) {
    throw new Error(
      'Page access token មិនមាន ឬផុតកំណត់។ សូមភ្ជាប់ Page ឡើងវិញ · Page access token is missing or expired.'
    );
  }
  return decryptToken(
    {
      ciphertext: page.page_token_enc,
      iv: page.token_iv,
      tag: page.token_tag,
    },
    { aad: page.id }
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Publishes a post to all (or failed-only) owned target Facebook Pages via real Meta Graph API.
 * - Verifies post ownership AND every target page ownership (anti-IDOR).
 * - Decrypts Page token strictly in memory for the duration of the Graph API call.
 * - Posts optional First Comment (`POST /{post-id}/comments`) upon publish success.
 * - Supports optional multi-page delay spacing (`delaySeconds`) to reduce spam signals.
 * - Records real per-page outcomes/errors in `post_targets`, writes `audit_logs`, and fires Telegram alerts.
 */
export async function executePostPublish(params: {
  userId: string;
  postId: string;
  retryFailedOnly?: boolean;
  delaySeconds?: number;
  ipAddress?: string | null;
}): Promise<PublishExecutionResult> {
  const post = await getPostWithTargetsForUser(params.userId, params.postId);
  if (!post) {
    throw new Error('POST_NOT_FOUND_OR_FORBIDDEN');
  }

  const targetsToRun = params.retryFailedOnly
    ? post.targets.filter((t) => t.publish_status === 'failed')
    : post.targets.filter((t) => t.publish_status !== 'published');

  if (targetsToRun.length === 0) {
    return {
      post,
      outcomes: [],
      hasRetryableFailure: false,
      publishedCount: post.targets.filter((t) => t.publish_status === 'published').length,
      failedCount: post.targets.filter((t) => t.publish_status === 'failed').length,
    };
  }

  // Verify user owns EVERY target page before executing any external Graph API call
  const ownedPages = new Map<string, PageRow>();
  for (const target of targetsToRun) {
    const page = await getPageForUser(params.userId, target.page_id);
    if (!page) {
      throw new Error('FORBIDDEN_PAGE_OWNERSHIP');
    }
    ownedPages.set(target.page_id, page);
  }

  await updatePostFields(post.id, { status: 'processing' });

  const mediaList = await getUserMediaByIds(params.userId, post.media_ids_json ?? []);
  const primaryMedia = mediaList[0] ?? null;
  const safeDelayMs = Math.min(Math.max(params.delaySeconds ?? 0, 0), 30) * 1000;

  const outcomes: TargetPublishOutcome[] = [];
  let hasRetryableFailure = false;

  for (let i = 0; i < targetsToRun.length; i += 1) {
    const target = targetsToRun[i]!;
    const page = ownedPages.get(target.page_id)!;

    if (i > 0 && safeDelayMs > 0) {
      await sleep(safeDelayMs);
    }

    if (page.status === 'expired' || page.status === 'disconnected') {
      const msg = `Page "${page.name}" is ${page.status}. សូមភ្ជាប់ Page ឡើងវិញតាម Facebook OAuth។`;
      await updatePostTargetResult(target.id, {
        publish_status: 'failed',
        error_message: msg,
      });
      outcomes.push({
        targetId: target.id,
        pageId: page.id,
        pageName: page.name,
        status: 'failed',
        errorMessage: msg,
        retryable: false,
      });
      continue;
    }

    try {
      // Decrypt Page Access Token strictly in memory ONLY inside this scope
      const pageAccessToken = decryptPageTokenInMemory(page);

      if (!isMetaConfigured()) {
        throw new Error(
          'Meta App មិនទាន់បានកំណត់នៅឡើយទេ (META_APP_ID / META_APP_SECRET)។ សូមកំណត់ Meta Developer keys ក្នុង .env.local ដើម្បីផុសពិតទៅកាន់ Facebook។'
        );
      }

      const res = await publishToFacebookPage({
        fbPageId: page.page_id,
        pageAccessToken,
        postType: post.post_type,
        caption: post.caption,
        linkUrl: post.link_url ?? null,
        mediaUrl: primaryMedia?.url ?? null,
        mediaType: primaryMedia?.type ?? null,
      });
      const externalPostId = res.externalPostId;
      let firstCommentId: string | null = null;

      // Post First Comment if provided and publish succeeded
      if (post.first_comment && post.first_comment.trim().length > 0) {
        const cmt = await postFacebookComment({
          targetObjectId: externalPostId,
          pageAccessToken,
          message: post.first_comment.trim(),
        });
        firstCommentId = cmt.id;
      }

      await updatePostTargetResult(target.id, {
        publish_status: 'published',
        external_post_id: externalPostId,
        first_comment_id: firstCommentId,
        error_message: null,
      });

      outcomes.push({
        targetId: target.id,
        pageId: page.id,
        pageName: page.name,
        status: 'published',
        externalPostId,
        firstCommentId,
      });
    } catch (err) {
      let message = 'Failed to publish to Facebook Page.';
      let retryable = false;

      if (err instanceof MetaGraphError) {
        message = err.message;
        retryable = err.isRetryable;
        if (err.isAuthError) {
          await updatePageStatus(page.id, err.code === 190 ? 'expired' : 'permission_issue');
        }
      } else if (err instanceof Error) {
        message = err.message;
      }

      if (retryable) {
        hasRetryableFailure = true;
      }

      await updatePostTargetResult(target.id, {
        publish_status: 'failed',
        error_message: message,
      });

      outcomes.push({
        targetId: target.id,
        pageId: page.id,
        pageName: page.name,
        status: 'failed',
        errorMessage: message,
        retryable,
      });
    }
  }

  const refreshed = (await getPostWithTargetsForUser(params.userId, post.id))!;
  const publishedCount = refreshed.targets.filter((t) => t.publish_status === 'published').length;
  const failedCount = refreshed.targets.filter((t) => t.publish_status === 'failed').length;

  const finalStatus =
    failedCount === 0
      ? 'published'
      : publishedCount > 0
        ? 'partial_failed'
        : 'failed';

  await updatePostFields(post.id, { status: finalStatus, locked_at: null });
  const finalPost = (await getPostWithTargetsForUser(params.userId, post.id))!;

  await recordAuditLog({
    userId: params.userId,
    action: params.retryFailedOnly ? 'post.retry_publish' : 'post.published',
    objectRef: post.id,
    ipAddress: params.ipAddress ?? null,
    metadata: {
      post_type: post.post_type,
      published_count: publishedCount,
      failed_count: failedCount,
      final_status: finalStatus,
    },
  });

  if (publishedCount > 0 && failedCount === 0) {
    await sendTelegramAlert({
      userId: params.userId,
      event: 'post_published',
      title: 'Post Published Successfully',
      body: `Published ${post.post_type.toUpperCase()} to ${publishedCount} Page(s).\nCaption: "${post.caption.slice(0, 90)}"`,
    });
  } else if (failedCount > 0) {
    const failedNames = outcomes
      .filter((o) => o.status === 'failed')
      .map((o) => `• ${o.pageName}: ${o.errorMessage ?? 'Error'}`)
      .join('\n');
    await sendTelegramAlert({
      userId: params.userId,
      event: 'post_failed',
      title: publishedCount > 0 ? 'Post Partially Failed' : 'Post Publish Failed',
      body: `Succeeded: ${publishedCount} | Failed: ${failedCount}\n${failedNames}`,
    });
  }

  return {
    post: finalPost,
    outcomes,
    hasRetryableFailure,
    publishedCount,
    failedCount,
  };
}
