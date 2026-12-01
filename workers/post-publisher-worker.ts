/**
 * Step 4: Scheduled Post Publisher Background Worker
 *
 * - Runs independently of user browsers (`npm run worker:publisher` or `--once`)
 * - Claims due UTC posts atomically via PostgreSQL `FOR UPDATE SKIP LOCKED`
 *   to guarantee zero duplicate publishing across horizontally scaled workers
 * - Implements rate-limit awareness and exponential backoff retry (up to 3 attempts)
 *   for temporary Meta Graph API / network errors
 */

import crypto from 'node:crypto';
import { claimDueScheduledPosts, updatePostFields } from '@/backend/db/repository';
import { executePostPublish } from '@/backend/services/publisher';

export const MAX_RETRY_ATTEMPTS = 3;
const BASE_BACKOFF_MS = 30_000; // 30s -> 120s -> 480s
const POLL_INTERVAL_MS = 10_000;

/**
 * Computes exponential backoff with random jitter for retry attempts 1..3.
 */
export function computeExponentialBackoffMs(attempt: number): number {
  const exp = Math.pow(4, Math.max(0, attempt - 1));
  const jitter = crypto.randomInt(1_000, 10_000);
  return BASE_BACKOFF_MS * exp + jitter;
}

export async function processDueScheduledPostsBatch(batchSize = 10): Promise<{
  claimed: number;
  published: number;
  retried: number;
  failed: number;
}> {
  const claimedPosts = await claimDueScheduledPosts(batchSize);
  let published = 0;
  let retried = 0;
  let failed = 0;

  for (const post of claimedPosts) {
    try {
      const result = await executePostPublish({
        userId: post.user_id,
        postId: post.id,
        retryFailedOnly: post.retry_count > 0,
      });

      if (result.failedCount === 0) {
        published += 1;
        continue;
      }

      // Exponential backoff retry up to 3 attempts when Meta returns transient/rate-limit errors
      const nextAttempt = post.retry_count + 1;
      if (result.hasRetryableFailure && nextAttempt <= MAX_RETRY_ATTEMPTS) {
        const delayMs = computeExponentialBackoffMs(nextAttempt);
        const nextRetryAt = new Date(Date.now() + delayMs).toISOString();
        await updatePostFields(post.id, {
          status: 'scheduled',
          retry_count: nextAttempt,
          next_retry_at: nextRetryAt,
          locked_at: null,
        });
        retried += 1;
        console.log(
          `[post-publisher-worker] Post ${post.id} scheduled for retry ${nextAttempt}/${MAX_RETRY_ATTEMPTS} at ${nextRetryAt}`
        );
      } else {
        failed += 1;
      }
    } catch (err) {
      const nextAttempt = post.retry_count + 1;
      if (nextAttempt <= MAX_RETRY_ATTEMPTS) {
        const delayMs = computeExponentialBackoffMs(nextAttempt);
        await updatePostFields(post.id, {
          status: 'scheduled',
          retry_count: nextAttempt,
          next_retry_at: new Date(Date.now() + delayMs).toISOString(),
          locked_at: null,
        });
        retried += 1;
      } else {
        await updatePostFields(post.id, { status: 'failed', locked_at: null });
        failed += 1;
      }
      console.error(
        `[post-publisher-worker] Error publishing post ${post.id}:`,
        err instanceof Error ? err.message : err
      );
    }
  }

  return { claimed: claimedPosts.length, published, retried, failed };
}

async function startWorkerLoop(): Promise<void> {
  const runOnce = process.argv.includes('--once');
  let shuttingDown = false;

  process.on('SIGINT', () => {
    shuttingDown = true;
  });
  process.on('SIGTERM', () => {
    shuttingDown = true;
  });

  console.log('[post-publisher-worker] started (mode=%s)', runOnce ? 'once' : 'daemon');

  do {
    try {
      const stats = await processDueScheduledPostsBatch(10);
      if (stats.claimed > 0) {
        console.log('[post-publisher-worker] batch:', JSON.stringify(stats));
      }
    } catch (err) {
      console.error(
        '[post-publisher-worker] poll error:',
        err instanceof Error ? err.message : err
      );
    }

    if (runOnce || shuttingDown) break;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  } while (!shuttingDown);

  console.log('[post-publisher-worker] stopped cleanly.');
}

if (require.main === module) {
  startWorkerLoop().catch((err) => {
    console.error('[post-publisher-worker] fatal:', err);
    process.exit(1);
  });
}
