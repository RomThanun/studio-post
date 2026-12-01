import { NextRequest, NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/security/env';
import { safeEqual, verifyMetaWebhookSignature } from '@/lib/security/crypto';
import {
  enqueueMetaCommentEvents,
  type MetaWebhookPayload,
} from '@/backend/services/comment-processor';
import { processWebhookQueueBatch } from '@/workers/webhook-queue-worker';

export const runtime = 'nodejs';

/**
 * GET /api/webhooks/meta
 * Meta Webhook Verification Handshake.
 * Verifies `hub.verify_token` against `META_WEBHOOK_VERIFY_TOKEN` using timingSafeEqual
 * and returns `hub.challenge` as plain text.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token') ?? '';
  const challenge = searchParams.get('hub.challenge') ?? '';

  const expected = getServerEnv().metaWebhookVerifyToken;
  if (mode === 'subscribe' && expected && token && safeEqual(token, expected)) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return NextResponse.json({ error: 'Webhook verification failed.' }, { status: 403 });
}

/**
 * POST /api/webhooks/meta
 * CRITICAL SECURITY:
 * 1. Reads raw request bytes BEFORE parsing JSON.
 * 2. Verifies `X-Hub-Signature-256` with HMAC-SHA256 + `META_APP_SECRET` using `crypto.timingSafeEqual`.
 * 3. Returns `401 Unauthorized` immediately if signature is missing or invalid.
 * 4. Enqueues payload asynchronously and triggers background processing while returning `200 OK` fast.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const signature = req.headers.get('x-hub-signature-256');
  const rawBuffer = Buffer.from(await req.arrayBuffer());

  if (!verifyMetaWebhookSignature(rawBuffer, signature)) {
    return NextResponse.json(
      { error: 'Invalid or missing X-Hub-Signature-256 webhook signature.' },
      { status: 401 }
    );
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBuffer.toString('utf8')) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Malformed JSON payload.' }, { status: 400 });
  }

  // Enqueue into `webhook_events_queue` quickly so worker handles 5-15s jitter & Graph API replies
  const queuedCount = await enqueueMetaCommentEvents(payload);

  if (queuedCount > 0) {
    // Non-blocking async dispatch so serverless/single-process setups also process replies promptly
    void processWebhookQueueBatch(queuedCount).catch((err) => {
      console.error(
        '[webhooks/meta] async queue processing error:',
        err instanceof Error ? err.message : err
      );
    });
  }

  return NextResponse.json({ received: true, queued: queuedCount }, { status: 200 });
}
