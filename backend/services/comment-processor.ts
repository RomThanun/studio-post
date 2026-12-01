import {
  countPageRepliesInLastHour,
  enqueueWebhookEvent,
  getCommentByExternalId,
  getPageByFbPageId,
  incrementRuleTriggerCount,
  insertComment,
  listEnabledRulesForPage,
  markCommentReplied,
} from '@/backend/db/repository';
import { decryptToken, hashAuthorId } from '@/lib/security/crypto';
import { evaluateCommentForAutoReply } from './rule-engine';
import { isMetaConfigured, postFacebookComment } from './meta-graph';
import { sendTelegramAlert } from './telegram';
import { recordAuditLog } from './audit';

if (typeof window !== 'undefined') {
  throw new Error(
    'SECURITY VIOLATION: backend/services/comment-processor.ts cannot run in browser bundles.'
  );
}

export interface IncomingMetaCommentEvent {
  fbPageId: string;
  commentId: string;
  postRef: string | null;
  commenterFbId: string;
  message: string;
}

export interface MetaWebhookPayload {
  object?: string;
  entry?: Array<{
    id?: string;
    changes?: Array<{
      field?: string;
      value?: {
        item?: string;
        verb?: string;
        comment_id?: string;
        post_id?: string;
        message?: string;
        from?: { id?: string; name?: string };
      };
    }>;
  }>;
}

/**
 * Extracts normalized new-comment events from a Meta `page` webhook payload.
 */
export function extractCommentEventsFromMetaPayload(
  payload: MetaWebhookPayload
): IncomingMetaCommentEvent[] {
  if (payload.object !== 'page' || !Array.isArray(payload.entry)) {
    return [];
  }

  const events: IncomingMetaCommentEvent[] = [];
  for (const entry of payload.entry) {
    const fbPageId = entry.id;
    if (!fbPageId || !Array.isArray(entry.changes)) continue;

    for (const change of entry.changes) {
      if (change.field !== 'feed' && change.field !== 'comments') continue;
      const val = change.value;
      if (!val) continue;
      // Only react to newly added comments
      if (val.item && val.item !== 'comment') continue;
      if (val.verb && val.verb !== 'add') continue;
      if (!val.comment_id || !val.message) continue;

      events.push({
        fbPageId,
        commentId: val.comment_id,
        postRef: val.post_id ?? null,
        commenterFbId: val.from?.id ?? '',
        message: val.message,
      });
    }
  }

  return events;
}

/**
 * Fast ingestion path: stores each event into `webhook_events_queue` with idempotency key
 * so `POST /api/webhooks/meta` returns `200 OK` immediately.
 */
export async function enqueueMetaCommentEvents(
  payload: MetaWebhookPayload
): Promise<number> {
  const events = extractCommentEventsFromMetaPayload(payload);
  let queued = 0;

  for (const evt of events) {
    const row = await enqueueWebhookEvent({
      event_key: `meta_comment:${evt.commentId}`,
      fb_page_id: evt.fbPageId,
      payload_json: evt as unknown as Record<string, unknown>,
    });
    if (row) queued += 1;
  }

  return queued;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Processes a single incoming comment event:
 * 1. Looks up connected Page
 * 2. Hashes commenter ID (`author_hash`) for privacy before saving to `comments`
 * 3. Runs Rule Engine (loop guard, banned words, rate cap, match type)
 * 4. Waits anti-spam random jitter (5–15 seconds, skippable in unit tests/interactive test mode)
 * 5. Decrypts Page Access Token in memory & posts reply via Meta Graph API
 * 6. Updates `comments.replied_at`, increments `comment_rules.trigger_count`, sends Telegram alert
 */
export async function processIncomingCommentEvent(
  event: IncomingMetaCommentEvent,
  options?: { skipJitterDelay?: boolean; sandboxMode?: boolean }
): Promise<{
  stored: boolean;
  replied: boolean;
  sandbox?: boolean;
  reason?: string;
  ruleName?: string;
  replyText?: string;
  authorHash?: string;
  delayMs?: number;
}> {
  const page = await getPageByFbPageId(event.fbPageId);
  if (!page) {
    return { stored: false, replied: false, reason: 'page_not_connected' };
  }

  // Self-comment infinite loop guard before even storing or replying
  if (event.commenterFbId && event.commenterFbId === page.page_id) {
    return { stored: false, replied: false, reason: 'self_comment_loop_guard' };
  }

  const authorHash = hashAuthorId(event.commenterFbId || `anon_${event.commentId}`);

  // Sandbox Tester: evaluates real saved PostgreSQL rules safely without sending to Meta or mutating comments
  if (options?.sandboxMode) {
    const [rules, repliesLastHour] = await Promise.all([
      listEnabledRulesForPage(page.id),
      countPageRepliesInLastHour(page.id),
    ]);

    const decision = evaluateCommentForAutoReply({
      commentText: event.message,
      commenterFbId: event.commenterFbId,
      pageFbId: page.page_id,
      bannedWords: page.banned_words_json ?? [],
      rules,
      alreadyReplied: false,
      repliesInLastHour: repliesLastHour,
      maxRepliesPerHour: page.max_replies_per_hour ?? 20,
    });

    if (!decision.shouldReply) {
      return {
        stored: false,
        replied: false,
        sandbox: true,
        reason: decision.reason,
        authorHash,
      };
    }

    const renderedReply = decision.matchedRule.reply_text
      .replace(/\{\{page_name\}\}/g, page.name)
      .replace(/\{\{user_name\}\}/g, 'បង');

    return {
      stored: false,
      replied: true,
      sandbox: true,
      ruleName: decision.matchedRule.name,
      replyText: renderedReply,
      authorHash,
      delayMs: decision.delayMs,
    };
  }

  const existing = await getCommentByExternalId(event.commentId);

  const storedComment =
    existing ??
    (await insertComment({
      page_id: page.id,
      comment_id: event.commentId,
      post_ref: event.postRef,
      author_hash: authorHash,
      message: event.message,
    }));

  const [rules, repliesLastHour] = await Promise.all([
    listEnabledRulesForPage(page.id),
    countPageRepliesInLastHour(page.id),
  ]);

  const decision = evaluateCommentForAutoReply({
    commentText: event.message,
    commenterFbId: event.commenterFbId,
    pageFbId: page.page_id,
    bannedWords: page.banned_words_json ?? [],
    rules,
    alreadyReplied: Boolean(storedComment.replied_at),
    repliesInLastHour: repliesLastHour,
    maxRepliesPerHour: page.max_replies_per_hour ?? 20,
  });

  if (!decision.shouldReply) {
    return { stored: true, replied: false, reason: decision.reason, authorHash };
  }

  // Anti-spam natural delay (5–15 seconds)
  if (!options?.skipJitterDelay) {
    await sleep(decision.delayMs);
  }

  try {
    if (!page.page_token_enc || !page.token_iv || !page.token_tag) {
      throw new Error('Missing encrypted Page token.');
    }

    const pageAccessToken = decryptToken(
      {
        ciphertext: page.page_token_enc,
        iv: page.token_iv,
        tag: page.token_tag,
      },
      { aad: page.id }
    );

    const renderedReply = decision.matchedRule.reply_text
      .replace(/\{\{page_name\}\}/g, page.name)
      .replace(/\{\{user_name\}\}/g, 'បង');

    if (!isMetaConfigured()) {
      throw new Error('Meta App credentials are not configured; cannot post live comment reply.');
    }

    await postFacebookComment({
      targetObjectId: event.commentId,
      pageAccessToken,
      message: renderedReply,
    });

    await markCommentReplied(storedComment.id, decision.matchedRule.id, null);
    await incrementRuleTriggerCount(decision.matchedRule.id);

    await recordAuditLog({
      userId: page.user_id,
      action: 'autoreply.triggered',
      objectRef: decision.matchedRule.id,
      metadata: {
        page_id: page.id,
        rule_name: decision.matchedRule.name,
        delay_ms: decision.delayMs,
      },
    });

    await sendTelegramAlert({
      userId: page.user_id,
      event: 'autoreply_triggered',
      title: `Auto-Reply Triggered (${page.name})`,
      body: `Rule: ${decision.matchedRule.name}\nComment: "${event.message.slice(0, 80)}"\nReply: "${renderedReply.slice(0, 80)}"`,
    });

    return {
      stored: true,
      replied: true,
      ruleName: decision.matchedRule.name,
      replyText: renderedReply,
      authorHash,
      delayMs: decision.delayMs,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Auto-reply API error';
    await markCommentReplied(storedComment.id, decision.matchedRule.id, errMsg);
    return { stored: true, replied: false, reason: errMsg };
  }
}
