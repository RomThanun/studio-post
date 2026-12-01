# Studio Post — Secure Facebook Page Management SaaS

A production-oriented, security-hardened **Facebook Page Management SaaS** built with **Next.js (App Router)**, **React**, **Tailwind CSS**, **strict TypeScript**, **PostgreSQL (Supabase with Row-Level Security)**, and **Noto Sans Khmer / Battambang** bilingual typography.

---

## Architecture & Folder Structure

```text
├── app/                         # Next.js App Router pages & Backend API routes (/app/api/*)
│   ├── (dashboard)/             # Dashboard shell (Pages, Composer, Scheduled, Auto-Reply, Media, Activity, Settings)
│   ├── tg/                      # Telegram Companion Mini App (/tg)
│   ├── privacy/                 # Public Meta Compliance Privacy Policy
│   ├── terms/                   # Public Terms of Service
│   ├── data-deletion/           # Public Data Deletion Instructions + Status Lookup
│   └── api/                     # Strict TypeScript API Route Handlers
├── frontend/                    # Client components, Khmer/English i18n, Asia/Phnom_Penh UTC+7 helpers
├── backend/                     # Supabase DB repository, Meta Graph API adapter, Storage, Publisher, Rule Engine, Telegram
├── lib/security/                # AES-256-GCM crypto, CORS/CSP/HSTS/rate-limit middleware, Zod schemas, Auth/IDOR guards
├── workers/                     # Independent background workers (daily token health, FOR UPDATE SKIP LOCKED publisher, webhook queue)
├── supabase/migrations/         # SQL schema migrations + forced RLS policies + atomic locking RPCs
└── tests/                       # Vitest security, crypto, magic-bytes, rule-engine, Telegram & timezone test suite
```

---

## Implemented 6-Step Blueprint

1. **Step 1 — Core Foundation & Security**
   - SQL migrations (`supabase/migrations/0001_initial_schema.sql`, `0002_scheduler_and_rules.sql`) for `users`, `meta_connections`, `pages`, `posts`, `post_targets`, `media_items`, `comment_rules`, `comments`, `audit_logs`, plus `telegram_links`, `webhook_events_queue`, and `data_deletion_requests`.
   - Row-Level Security (`ENABLE` + `FORCE ROW LEVEL SECURITY`) on every table.
   - `lib/security/crypto.ts`: AES-256-GCM encryption/decryption using 32-byte `TOKEN_ENCRYPTION_KEY` + AAD context binding.
   - `lib/security/middleware.ts` & `middleware.ts`: Strict CORS allowlist, CSP, HSTS, `X-Frame-Options`, IP sliding-window rate limiting, and Zod input validation.
   - Responsive PWA Dashboard Shell with Khmer (`Noto Sans Khmer`, `Battambang`) and English support.
2. **Step 2 — Official Meta OAuth 2.0 & Page Sync**
   - `GET /api/auth/facebook/start` (cryptographic `state` in HttpOnly/Secure/SameSite=Lax cookie, 10-min TTL, official Meta scopes).
   - `GET /api/auth/facebook/callback` (constant-time CSRF check, short → long-lived token exchange, `/me/accounts`, AES-256-GCM encryption, audit logging without tokens).
   - Pages Manager UI (`Connected`, `Permission Issue`, `Expired` badges, Reconnect/Refresh, Disconnect Page token wipe).
   - `workers/token-health-check.ts` daily background token health monitor.
3. **Step 3 — Multi-Page Composer, Secure Upload & Instant Publish**
   - Composer UI supporting Text, Photo, Video, and Story + optional First Comment + Live Preview + multi-page checklist + Retry Failed.
   - `POST /api/media/upload`: MIME + binary magic-byte validation (JPG, PNG, WEBP, MP4, MOV), strict file size caps, random sanitized UUID filenames, Supabase Storage / Cloudflare R2 upload.
   - `POST /api/posts/:id/publish`: IDOR ownership verification, in-memory Page token decryption, Meta Graph API publish + First Comment, per-page `post_targets` tracking.
4. **Step 4 — Post Scheduler & Background Worker**
   - Composer Date & Time picker defaulting to `Asia/Phnom_Penh` (UTC+7), converted to UTC for database storage.
   - `POST /api/posts/:id/schedule` + `PATCH /api/posts/:id` (Edit, Pause, Resume, Cancel).
   - `workers/post-publisher-worker.ts` using PostgreSQL `FOR UPDATE SKIP LOCKED` + exponential backoff retry (up to 3 attempts).
   - Scheduled Posts Calendar & List View.
5. **Step 5 — Auto-Reply Engine & Secure Meta Webhooks**
   - `GET/POST /api/webhooks/meta` with raw-body `X-Hub-Signature-256` HMAC-SHA256 `timingSafeEqual` verification, fast `200 OK` queue ingestion, and hashed `author_hash`.
   - Rule Engine (`keyword_contains`, `keyword_exact`, `regex` with ReDoS guard, `any`), Banned Words filter, self-comment infinite loop guard, max 1 reply/comment, 5–15s anti-spam jitter, and hourly per-page rate cap.
   - Auto-Reply Rules UI & Comment Inbox.
6. **Step 6 — Telegram Mini App, Compliance Pages & Security Hardening**
   - `POST /api/tg/webhook` (`X-Telegram-Bot-Api-Secret-Token` check), `POST /api/tg/auth` (`Telegram.WebApp.initData` HMAC-SHA256 + 5-min `auth_date` check), `/tg` Mini App, and Telegram alerts.
   - Public `/privacy`, `/terms`, `/data-deletion` pages + `POST /api/meta/data-deletion` signed request callback.
   - Activity / Audit Log UI (`/activity`) and automated secret-leak test suite.

---

## Quick Start

1. Copy `.env.example` to `.env.local` and generate a 32-byte `TOKEN_ENCRYPTION_KEY`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
2. Apply SQL migrations to Supabase:
   - Run `supabase/migrations/0001_initial_schema.sql`
   - Run `supabase/migrations/0002_scheduler_and_rules.sql`
3. Start the web app:
   ```bash
   npm install
   npm run dev
   ```
4. Run tests & production build:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
5. Run background workers independently:
   ```bash
   npm run worker:publisher
   npm run worker:webhooks
   npm run worker:tokens
   ```
