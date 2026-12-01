import { NextRequest, NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/security/env';
import { safeEqual } from '@/lib/security/crypto';
import { processDueScheduledPostsBatch } from '@/workers/post-publisher-worker';
import { processWebhookQueueBatch } from '@/workers/webhook-queue-worker';

export const runtime = 'nodejs';

function verifyCronAuthorization(req: NextRequest): boolean {
  const { cronSecret } = getServerEnv();
  if (!cronSecret || cronSecret.length < 16) {
    return false;
  }
  const authHeader = req.headers.get('authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return false;
  }
  const provided = authHeader.slice('Bearer '.length).trim();
  if (!provided) return false;
  return safeEqual(provided, cronSecret);
}

async function handleCron(req: NextRequest): Promise<NextResponse> {
  if (!verifyCronAuthorization(req)) {
    return NextResponse.json(
      { error: 'Unauthorized: invalid or missing CRON_SECRET Bearer token.' },
      { status: 401 }
    );
  }

  try {
    const [postsStats, webhookStats] = await Promise.all([
      processDueScheduledPostsBatch(20),
      processWebhookQueueBatch(20),
    ]);

    return NextResponse.json({
      ok: true,
      executedAt: new Date().toISOString(),
      scheduledPosts: postsStats,
      webhookQueue: webhookStats,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Cron execution failed.';
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

/**
 * POST /api/cron/publish-scheduled
 * Triggered by Vercel Cron / Supabase pg_cron / external scheduler with `Authorization: Bearer ${CRON_SECRET}`.
 * Atomically claims due UTC posts via PostgreSQL `FOR UPDATE SKIP LOCKED` and publishes to Meta Graph API.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  return handleCron(req);
}

/**
 * GET /api/cron/publish-scheduled
 * Supported for Vercel Cron Jobs (which issue GET requests with `Authorization: Bearer ${CRON_SECRET}`).
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  return handleCron(req);
}
