-- ============================================================================
-- Studio Post — Complete Production PostgreSQL Schema for Supabase SQL Editor
-- Run this entire script once in: Supabase Dashboard -> SQL Editor -> New Query
--
-- Includes:
-- 1. All core & supporting tables (users, meta_connections, pages, media_items,
--    posts, post_targets, comment_rules, comments, audit_logs, telegram_links,
--    webhook_events_queue, data_deletion_requests)
-- 2. Strict Row-Level Security (RLS) policies on EVERY table
-- 3. Supabase Auth trigger to auto-create public.users profile on Sign Up / OAuth
-- 4. Supabase Storage `media` bucket + per-user access policies
-- 5. Atomic `FOR UPDATE SKIP LOCKED` scheduler & webhook RPC functions
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. USERS (Synced 1:1 with Supabase auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id             UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email          TEXT UNIQUE,
  name           TEXT NOT NULL,
  avatar_url     TEXT,
  role           TEXT NOT NULL DEFAULT 'user'
                   CHECK (role IN ('user', 'admin')),
  plan_status    TEXT NOT NULL DEFAULT 'trial'
                   CHECK (plan_status IN ('trial', 'active', 'expired', 'cancelled')),
  trial_ends_at  TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days'),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically create a public.users profile whenever someone signs up via Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (id, email, name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NEW.raw_user_meta_data ->> 'full_name',
      NEW.raw_user_meta_data ->> 'name',
      SPLIT_PART(COALESCE(NEW.email, 'User'), '@', 1)
    ),
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = COALESCE(EXCLUDED.email, public.users.email),
        name = COALESCE(NULLIF(EXCLUDED.name, ''), public.users.name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.users.avatar_url);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. META CONNECTIONS (AES-256-GCM Encrypted User Access Tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meta_connections (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  fb_user_id       TEXT NOT NULL,
  fb_user_name     TEXT,
  access_token_enc TEXT NOT NULL,
  token_iv         TEXT NOT NULL,
  token_tag        TEXT NOT NULL,
  scopes_json      JSONB NOT NULL DEFAULT '[]'::jsonb,
  expires_at       TIMESTAMPTZ,
  refreshed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status           TEXT NOT NULL DEFAULT 'active'
                     CHECK (status IN ('active', 'expiring_soon', 'expired', 'revoked')),
  UNIQUE (user_id, fb_user_id)
);

CREATE INDEX IF NOT EXISTS idx_meta_connections_user_id ON public.meta_connections(user_id);
CREATE INDEX IF NOT EXISTS idx_meta_connections_fb_user_id ON public.meta_connections(fb_user_id);
CREATE INDEX IF NOT EXISTS idx_meta_connections_expires_at ON public.meta_connections(expires_at);

-- ----------------------------------------------------------------------------
-- 3. PAGES (AES-256-GCM Encrypted Page Access Tokens)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pages (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  page_id               TEXT NOT NULL,
  name                  TEXT NOT NULL,
  category              TEXT,
  page_token_enc        TEXT,
  token_iv              TEXT,
  token_tag             TEXT,
  status                TEXT NOT NULL DEFAULT 'connected'
                          CHECK (status IN ('connected', 'permission_issue', 'expired', 'disconnected')),
  banned_words_json     JSONB NOT NULL DEFAULT '[]'::jsonb,
  max_replies_per_hour  INTEGER NOT NULL DEFAULT 20 CHECK (max_replies_per_hour BETWEEN 1 AND 200),
  connected_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, page_id)
);

CREATE INDEX IF NOT EXISTS idx_pages_user_id ON public.pages(user_id);
CREATE INDEX IF NOT EXISTS idx_pages_page_id ON public.pages(page_id);
CREATE INDEX IF NOT EXISTS idx_pages_status ON public.pages(status);

-- ----------------------------------------------------------------------------
-- 4. MEDIA ITEMS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.media_items (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type          TEXT NOT NULL CHECK (type IN ('image', 'video')),
  url           TEXT NOT NULL,
  thumb_url     TEXT,
  filename      TEXT,
  mime_type     TEXT,
  size_bytes    BIGINT,
  storage_path  TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_items_user_id ON public.media_items(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. POSTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.posts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  post_type      TEXT NOT NULL CHECK (post_type IN ('text', 'photo', 'video', 'story')),
  caption        TEXT NOT NULL DEFAULT '',
  first_comment  TEXT,
  link_url       TEXT,
  media_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  scheduled_at   TIMESTAMPTZ, -- Always stored in UTC
  status         TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'scheduled', 'processing', 'published', 'partial_failed', 'failed', 'paused', 'cancelled')),
  retry_count    INTEGER NOT NULL DEFAULT 0,
  next_retry_at  TIMESTAMPTZ,
  locked_at      TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_posts_user_id ON public.posts(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_schedule_due
  ON public.posts(status, scheduled_at, next_retry_at)
  WHERE status IN ('scheduled', 'processing');

-- ----------------------------------------------------------------------------
-- 6. POST TARGETS (Per-Page Publish Delivery & Error Tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.post_targets (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id          UUID NOT NULL REFERENCES public.posts(id) ON DELETE CASCADE,
  page_id          UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  publish_status   TEXT NOT NULL DEFAULT 'pending'
                     CHECK (publish_status IN ('pending', 'queued', 'published', 'failed')),
  external_post_id TEXT,
  first_comment_id TEXT,
  error_message    TEXT,
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (post_id, page_id)
);

CREATE INDEX IF NOT EXISTS idx_post_targets_post_id ON public.post_targets(post_id);
CREATE INDEX IF NOT EXISTS idx_post_targets_page_id ON public.post_targets(page_id);

-- ----------------------------------------------------------------------------
-- 7. COMMENT RULES (Auto-Reply Engine)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.comment_rules (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id        UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  match_type     TEXT NOT NULL
                   CHECK (match_type IN ('keyword_contains', 'keyword_exact', 'regex', 'any')),
  keywords_json  JSONB NOT NULL DEFAULT '[]'::jsonb,
  reply_text     TEXT NOT NULL,
  enabled        BOOLEAN NOT NULL DEFAULT TRUE,
  trigger_count  INTEGER NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_comment_rules_page_id ON public.comment_rules(page_id) WHERE enabled = TRUE;

-- ----------------------------------------------------------------------------
-- 8. COMMENTS (Privacy-Safe Hashed Author IDs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.comments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id     UUID NOT NULL REFERENCES public.pages(id) ON DELETE CASCADE,
  comment_id  TEXT NOT NULL UNIQUE,
  post_ref    TEXT,
  author_hash TEXT NOT NULL,
  message     TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  replied_at  TIMESTAMPTZ,
  rule_id     UUID REFERENCES public.comment_rules(id) ON DELETE SET NULL,
  reply_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_comments_page_received ON public.comments(page_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_comments_page_replied ON public.comments(page_id, replied_at) WHERE replied_at IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 9. AUDIT LOGS (Secrets strictly redacted)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  object_ref TEXT,
  ip_address TEXT,
  metadata   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_created ON public.audit_logs(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. TELEGRAM LINKS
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

-- ----------------------------------------------------------------------------
-- 11. WEBHOOK EVENTS QUEUE (Server-only async ingestion)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.webhook_events_queue (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key     TEXT NOT NULL UNIQUE,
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

-- ----------------------------------------------------------------------------
-- 12. META DATA DELETION REQUESTS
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

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) — ENABLED & FORCED ON ALL 12 TABLES
-- ============================================================================

ALTER TABLE public.users                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_connections       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_items            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_targets           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_rules          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_links         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events_queue   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.users                  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.meta_connections       FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pages                  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.media_items            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.posts                  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.post_targets           FORCE ROW LEVEL SECURITY;
ALTER TABLE public.comment_rules          FORCE ROW LEVEL SECURITY;
ALTER TABLE public.comments               FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs             FORCE ROW LEVEL SECURITY;
ALTER TABLE public.telegram_links         FORCE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events_queue   FORCE ROW LEVEL SECURITY;
ALTER TABLE public.data_deletion_requests FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.users, public.meta_connections, public.pages, public.media_items,
  public.posts, public.post_targets, public.comment_rules, public.comments, public.audit_logs,
  public.telegram_links, public.webhook_events_queue, public.data_deletion_requests
  FROM anon;

REVOKE ALL ON public.webhook_events_queue, public.data_deletion_requests FROM authenticated;

DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
  FOR SELECT TO authenticated USING (id = auth.uid());

DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users
  FOR UPDATE TO authenticated USING (id = auth.uid()) WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS meta_connections_own_all ON public.meta_connections;
CREATE POLICY meta_connections_own_all ON public.meta_connections
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS pages_own_all ON public.pages;
CREATE POLICY pages_own_all ON public.pages
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS media_items_own_all ON public.media_items;
CREATE POLICY media_items_own_all ON public.media_items
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS posts_own_all ON public.posts;
CREATE POLICY posts_own_all ON public.posts
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS post_targets_own_all ON public.post_targets;
CREATE POLICY post_targets_own_all ON public.post_targets
  FOR ALL TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_targets.post_id AND p.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.pages pg WHERE pg.id = post_targets.page_id AND pg.user_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.posts p WHERE p.id = post_targets.post_id AND p.user_id = auth.uid())
    AND EXISTS (SELECT 1 FROM public.pages pg WHERE pg.id = post_targets.page_id AND pg.user_id = auth.uid())
  );

DROP POLICY IF EXISTS comment_rules_own_all ON public.comment_rules;
CREATE POLICY comment_rules_own_all ON public.comment_rules
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.pages pg WHERE pg.id = comment_rules.page_id AND pg.user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.pages pg WHERE pg.id = comment_rules.page_id AND pg.user_id = auth.uid()));

DROP POLICY IF EXISTS comments_own_select ON public.comments;
CREATE POLICY comments_own_select ON public.comments
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.pages pg WHERE pg.id = comments.page_id AND pg.user_id = auth.uid()));

DROP POLICY IF EXISTS audit_logs_own_select ON public.audit_logs;
CREATE POLICY audit_logs_own_select ON public.audit_logs
  FOR SELECT TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS telegram_links_own_all ON public.telegram_links;
CREATE POLICY telegram_links_own_all ON public.telegram_links
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ============================================================================
-- SUPABASE STORAGE: `media` BUCKET + USER-SCOPED RLS POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'media',
  'media',
  TRUE,
  104857600, -- 100 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS media_public_read ON storage.objects;
CREATE POLICY media_public_read ON storage.objects
  FOR SELECT USING (bucket_id = 'media');

DROP POLICY IF EXISTS media_auth_insert_own ON storage.objects;
CREATE POLICY media_auth_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS media_auth_delete_own ON storage.objects;
CREATE POLICY media_auth_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- ATOMIC LOCKING RPCs FOR CRON & BACKGROUND WORKERS (FOR UPDATE SKIP LOCKED)
-- ============================================================================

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
