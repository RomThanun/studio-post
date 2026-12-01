-- ============================================================================
-- Migration 0002: Scheduler Locking, Webhook Queue, Telegram Links &
--                 Meta Data Deletion Requests (with RLS)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TELEGRAM LINKS (Companion Mini App & Notifications)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.telegram_links (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  telegram_user_id  BIGINT NOT NULL UNIQUE,
  chat_id           BIGINT NOT NULL,
  username          TEXT,
  notify_published  BOOLEAN NOT NULL DEFAULT TRUE,
  notify_failed     BOOLEAN NOT NULL DEFAULT TRUE,
  notify_autoreply  BOOLEAN NOT NULL DEFAULT TRUE,
  linked_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id)
);

ALTER TABLE public.telegram_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_links FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.telegram_links FROM anon;

DROP POLICY IF EXISTS telegram_links_own_all ON public.telegram_links;
CREATE POLICY telegram_links_own_all ON public.telegram_links
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- 2. WEBHOOK EVENTS QUEUE (Fast 200 OK Ingestion + Async Processing)
--    Server-only internal table: RLS enabled with no user-facing access.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_events_queue (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key     TEXT NOT NULL UNIQUE, -- Idempotency key (e.g. fb_comment_id)
  fb_page_id    TEXT NOT NULL,
  payload_json  JSONB NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'processing', 'done', 'failed')),
  attempts      INTEGER NOT NULL DEFAULT 0,
  available_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  error_message TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_webhook_queue_pending
  ON public.webhook_events_queue(status, available_at)
  WHERE status = 'pending';

ALTER TABLE public.webhook_events_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events_queue FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.webhook_events_queue FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. META DATA DELETION REQUESTS (Compliance Callback Tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.data_deletion_requests (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  confirmation_code TEXT NOT NULL UNIQUE,
  fb_user_id_hash   TEXT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'completed'
                      CHECK (status IN ('pending', 'completed', 'failed')),
  requested_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at      TIMESTAMPTZ
);

ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.data_deletion_requests FROM anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. ATOMIC POST SCHEDULER CLAIM FUNCTION (FOR UPDATE SKIP LOCKED)
--    Prevents duplicate publishing when multiple worker instances poll in parallel.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_due_scheduled_posts(p_limit INTEGER DEFAULT 10)
RETURNS SETOF public.posts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT id
    FROM public.posts
    WHERE status = 'scheduled'
      AND scheduled_at IS NOT NULL
      AND scheduled_at <= NOW()
      AND (next_retry_at IS NULL OR next_retry_at <= NOW())
    ORDER BY scheduled_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.posts p
  SET status = 'processing',
      locked_at = NOW(),
      updated_at = NOW()
  FROM due
  WHERE p.id = due.id
  RETURNING p.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_due_scheduled_posts(INTEGER) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. ATOMIC WEBHOOK QUEUE CLAIM FUNCTION (FOR UPDATE SKIP LOCKED)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.claim_pending_webhook_events(p_limit INTEGER DEFAULT 20)
RETURNS SETOF public.webhook_events_queue
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT id
    FROM public.webhook_events_queue
    WHERE status = 'pending'
      AND available_at <= NOW()
    ORDER BY available_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.webhook_events_queue q
  SET status = 'processing',
      attempts = q.attempts + 1
  FROM due
  WHERE q.id = due.id
  RETURNING q.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_pending_webhook_events(INTEGER) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. ATOMIC INCREMENT RULE TRIGGER COUNT
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.increment_rule_trigger_count(p_rule_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.comment_rules
  SET trigger_count = trigger_count + 1
  WHERE id = p_rule_id;
$$;

REVOKE ALL ON FUNCTION public.increment_rule_trigger_count(UUID) FROM PUBLIC, anon, authenticated;
