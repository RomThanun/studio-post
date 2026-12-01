/**
 * Step 5: Async Meta Comment Webhook Queue Worker
 *
 * Consumes events enqueued by `POST /api/webhooks/meta` so the HTTP endpoint responds
 * `200 OK` immediately while this worker enforces:
 * - Privacy hashing (`author_hash`)
 * - Rule matching (`keyword_exact`, `keyword_contains`, `regex`, `any`)
 * - Banned words filter + self-comment loop prevention
 * - Anti-spam throttling (max 1 reply per comment, 5-15s random delay, per-page rate cap)
 */

import {
  claimPendingWebhookEvents,
  finishWebhookEvent,
} from '@/backend/db/repository';
import {
  processIncomingCommentEvent,
  type IncomingMetaCommentEvent,
} from '@/backend/services/comment-processor';

const POLL_INTERVAL_MS = 3_000;

export async function processWebhookQueueBatch(batchSize = 15): Promise<{
  claimed: number;
  replied: number;
  failed: number;
}> {
  const events = await claimPendingWebhookEvents(batchSize);
  let replied = 0;
  let failed = 0;

  for (const item of events) {
    try {
      const payload = item.payload_json as unknown as IncomingMetaCommentEvent;
      const outcome = await processIncomingCommentEvent(payload);
      if (outcome.replied) replied += 1;
      await finishWebhookEvent(item.id, 'done', null);
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message : 'Webhook processing failed';
      await finishWebhookEvent(item.id, 'failed', msg);
    }
  }

  return { claimed: events.length, replied, failed };
}

async function startWebhookWorker(): Promise<void> {
  const runOnce = process.argv.includes('--once');
  let shuttingDown = false;

  process.on('SIGINT', () => {
    shuttingDown = true;
  });
  process.on('SIGTERM', () => {
    shuttingDown = true;
  });

  console.log('[webhook-queue-worker] started (mode=%s)', runOnce ? 'once' : 'daemon');

  do {
    try {
      const stats = await processWebhookQueueBatch(15);
      if (stats.claimed > 0) {
        console.log('[webhook-queue-worker] batch:', JSON.stringify(stats));
      }
    } catch (err) {
      console.error(
        '[webhook-queue-worker] poll error:',
        err instanceof Error ? err.message : err
      );
    }

    if (runOnce || shuttingDown) break;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  } while (!shuttingDown);

  console.log('[webhook-queue-worker] stopped cleanly.');
}

if (require.main === module) {
  startWebhookWorker().catch((err) => {
    console.error('[webhook-queue-worker] fatal:', err);
    process.exit(1);
  });
}
