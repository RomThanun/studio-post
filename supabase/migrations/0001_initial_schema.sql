-- ============================================================================
-- Migration 0001: Core Schema + Row-Level Security (RLS)
-- CamboPost Facebook Page Management SaaS (PostgreSQL / Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. USERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.users (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email          TEXT UNIQUE,
  name           TEXT NOT NULL,
  role           TEXT NOT NULL DEFAULT 'user'
                   CHECK (role IN ('user', 'admin')),
  plan_status    TEXT NOT NULL DEFAULT 'trial'
                   CHECK (plan_status IN ('trial', 'active', 'expired', 'cancelled')),
  trial_ends_at  TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '14 days'),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. META CONNECTIONS (Encrypted User Access Tokens — AES-256-GCM)
--    Never store raw access tokens in plaintext.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meta_connections (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  fb_user_id       TEXT NOT NULL,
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
-- 3. PAGES (Encrypted Page Access Tokens — AES-256-GCM)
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
-- 6. POST TARGETS (Per-Page Publish Status)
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
-- 9. AUDIT LOGS (Never store raw tokens or secrets)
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

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES — ENABLED ON ALL TABLES
-- Users can ONLY access their own records via auth.uid().
-- Server workers using Supabase service_role bypass RLS only with explicit
-- application-level ownership checks.
-- ============================================================================

ALTER TABLE public.users            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meta_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pages            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_items      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.posts            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_targets     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_rules    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs       ENABLE ROW LEVEL SECURITY;

-- Enforce even for table owners when querying via authenticated role
ALTER TABLE public.users            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.meta_connections FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pages            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.media_items      FORCE ROW LEVEL SECURITY;
ALTER TABLE public.posts            FORCE ROW LEVEL SECURITY;
ALTER TABLE public.post_targets     FORCE ROW LEVEL SECURITY;
ALTER TABLE public.comment_rules    FORCE ROW LEVEL SECURITY;
ALTER TABLE public.comments         FORCE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs       FORCE ROW LEVEL SECURITY;

-- Deny all direct anonymous access
REVOKE ALL ON public.users, public.meta_connections, public.pages, public.media_items,
  public.posts, public.post_targets, public.comment_rules, public.comments, public.audit_logs
  FROM anon;

-- USERS: own profile only
DROP POLICY IF EXISTS users_select_own ON public.users;
CREATE POLICY users_select_own ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid());

DROP POLICY IF EXISTS users_update_own ON public.users;
CREATE POLICY users_update_own ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- META_CONNECTIONS: own connections only (tokens remain encrypted at rest)
DROP POLICY IF EXISTS meta_connections_own_all ON public.meta_connections;
CREATE POLICY meta_connections_own_all ON public.meta_connections
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- PAGES: own pages only
DROP POLICY IF EXISTS pages_own_all ON public.pages;
CREATE POLICY pages_own_all ON public.pages
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- MEDIA_ITEMS: own media only
DROP POLICY IF EXISTS media_items_own_all ON public.media_items;
CREATE POLICY media_items_own_all ON public.media_items
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- POSTS: own posts only
DROP POLICY IF EXISTS posts_own_all ON public.posts;
CREATE POLICY posts_own_all ON public.posts
  FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- POST_TARGETS: must own BOTH the parent post AND the target page (anti-IDOR)
DROP POLICY IF EXISTS post_targets_own_all ON public.post_targets;
CREATE POLICY post_targets_own_all ON public.post_targets
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_targets.post_id AND p.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.pages pg
      WHERE pg.id = post_targets.page_id AND pg.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.posts p
      WHERE p.id = post_targets.post_id AND p.user_id = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM public.pages pg
      WHERE pg.id = post_targets.page_id AND pg.user_id = auth.uid()
    )
  );

-- COMMENT_RULES: must own the page
DROP POLICY IF EXISTS comment_rules_own_all ON public.comment_rules;
CREATE POLICY comment_rules_own_all ON public.comment_rules
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pages pg
      WHERE pg.id = comment_rules.page_id AND pg.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.pages pg
      WHERE pg.id = comment_rules.page_id AND pg.user_id = auth.uid()
    )
  );

-- COMMENTS: must own the page
DROP POLICY IF EXISTS comments_own_select ON public.comments;
CREATE POLICY comments_own_select ON public.comments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.pages pg
      WHERE pg.id = comments.page_id AND pg.user_id = auth.uid()
    )
  );

-- AUDIT_LOGS: read own audit logs; inserts performed by server
DROP POLICY IF EXISTS audit_logs_own_select ON public.audit_logs;
CREATE POLICY audit_logs_own_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());
