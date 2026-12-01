# វិភាគឧបករណ៍ CamboPost និងផែនការបង្កើតឧបករណ៍ស្រដៀងគ្នា (ភាសាខ្មែរ)

> កំណត់សម្គាល់វិសាលភាព៖ ឯកសារនេះវិភាគផ្អែកលើទំព័រសាធារណៈរបស់ cambopost.com និងខ្លឹមសារដែលបង្ហាញជាសាធារណៈ។ វីដេអូ TikTok ផ្ទាល់មិនបានពិនិត្យតាមស៊ុម (frame-by-frame) ទេ ដូច្នេះផ្នែកខ្លះអំពីវីដេអូគ្រាន់តែជាគំរូរចនាប័ទ្ម (format-level) ប៉ុណ្ណោះ មិនមែនការអះអាងលើរាល់ឈុតនីមួយៗឡើយ។

---

## ១. ឧបករណ៍នេះជាអ្វី (Product definition)

**CamboPost** គឺជា **Software as a Service (SaaS) លើបណ្ដាញ (web app)** សម្រាប់គ្រប់គ្រង និងផ្សព្វផ្សាយមាតិកាលើ **Facebook Page** ជំនួសឱ្យការផុសដោយដៃមួយ Pageៗ។ គេហទំព័រផ្លូវការពណ៌នាថា៖ *“Manage Facebook Pages, publish photos and videos, schedule posts, and automate comment replies — all in one place.”* <RichMediaReference>["https://cambopost.com/about/","https://cambopost.com/features/"]</RichMediaReference>

ចំណុចសំខាន់ៗ៖

| ធាតុ | សង្កេតឃើញ |
|---|---|
| ប្រភេទផលិតផល | Web-based software សម្រាប់ Facebook Page workflows (ឯករាជ្យពី Meta មិនមែនជាសេវាប្រៃសណីយ៍) |
| ប៉ុស្តិ៍ប្រើប្រាស់ | Web interface (desktop + mobile browser) និង **Telegram Mini App** `@CamboPostAppBot` |
| ចំណុចភ្ជាប់ខាងក្រោយ | **Meta Graph API** និង **Facebook OAuth 2.0** (ចូលដោយ Facebook Login) |
| អ្នកប្រើប្រាស់គោលដៅ | អ្នកគ្រប់គ្រង Page, ក្រុមការងារកុងទីង (content team), អាជីវកម្មខ្នាតតូច–មធ្យមនៅកម្ពុជា |
| ម៉ូដែលអាជីវកម្ម | សាកល្បងឥតគិតថ្លៃ ១៤ ថ្ងៃ (free trial) បន្ទាប់មូលជាវ (subscription); តម្លៃលីសតាំងបង្ហាញក្នុង App; ស្រង់ពីឃ្លីបផ្សព្វផ្សាយថាបង់តាម ABA / KHQR (តម្លៃផ្លូវការមិនបានបង្ហោះជាសាធារណៈ) |
| ការគាំទ្រ | Support email, ទំព័រ Privacy Policy, Terms និង Data Deletion ផ្លូវការ |

ប្រភពផ្លូវការ៖ Home `https://cambopost.com/` · Features `/features/` · About `/about/` · FAQ `/faq/` · Contact `/contact/` · Privacy `/privacy/` · Data Deletion `/data-deletion/`។

---

## ២. មុខងារដែលគេសង្កេតឃើញ (Feature inventory)

សញ្ញា៖ ✅ បញ្ជាក់ពីគេហទំព័រផ្លូវការ · 🎬 ឃើញក្នុងឃ្លីបផ្សព្វផ្សាយ (ស្គ្រីនក្នុងវីដេអូ) មិនទាន់បញ្ជាក់ដោយ FAQ/Features ផ្ទាល់។

| # | មុខងារ | តួនាទី | កម្រិត |
|---|---|---|---|
| 1 | ចូលដោយ Facebook (OAuth 2.0) | ភ្ជាប់គណនី និងសុំសិទ្ធិ Page ដោយមិនសួរពាក្យសម្ងាត់ | ✅ |
| 2 | បញ្ជី Pages ដែលភ្ជាប់ | មើល Page ទាំងអស់ ក្នុងផ្ទាំងតែមួយ | ✅ |
| 3 | Composer៖ Post អត្ថបទ (Text) | និពន្ធចំណង + caption | ✅ |
| 4 | Composer៖ Photo Post | ផ្ទុករូបភាព និងផ្សព្វផ្សាយ | ✅ |
| 5 | Composer៖ Video Post | ផ្ទុក/រៀបចំវីដេអូសម្រាប់ផ្សាយ | ✅ |
| 6 | Story (Photo/Video Story) | ផ្សាយ Story លើ Page | 🎬 |
| 7 | Power Editor (PE) | និពន្ធលម្អិត៖ caption, first comment, ជ្រើស Page មុនផ្សាយ | 🎬 |
| 8 | Multi-Page publishing | ជ្រើស Page ច្រើន ផុសមួយចុចដល់គ្រប់ Page | ✅ |
| 9 | Scheduling (កំណត់ពេល) | រៀបចំ Post ទុកផ្សាយតាមម៉ោងអនាគត | ✅ |
| 10 | First Comment | បន្ថែម comment ដំបូង (ពេលគាំទ្រដោយ Meta) | ✅ |
| 11 | Auto Reply Comments | បង្កើត Rule (ឧ. ពាក្យគន្លឹះ) ឆ្លើយ comment ថ្មីដោយស្វ័យប្រវត្តិ | ✅ |
| 12 | Comment workflow / Inbox | មើល និងរៀបចំ comment របស់ Page | ✅ |
| 13 | Media prep tools | រៀបចំរូប/វីដេអូមុនផ្សាយ | ✅ |
| 14 | ឧបករណ៍កែវីដេអូខ្នាតតូច | Blur, Crop, ផ្ទាំង Logo/Thumbnail | 🎬 |
| 15 | Video source from link | បញ្ចូលវីដេអូតាមតំណ (FB / TikTok / YouTube / IG) | 🎬 |
| 16 | Telegram Mini App | ប្រើការងារស្នូលតាម Telegram | ✅ |
| 17 | Plan / Billing | Trial ១៤ ថ្ងៃ, Plan subscription, កំណត់ចំនួន Page តាម Plan | ✅ (FAQ) / 🎬 (តម្លៃ) |
| 18 | Web responsive | ប្រើបានទាំងកុំព្យូទ័រ និងទូរស័ព្ទ | ✅ |

**មេរៀនពីការរចនា (product logic)**៖ ផលិតផលនេះមិនព្យាយាមធ្វើអ្វីៗទាំងអស់ទេ។ វាផ្ដោតលើ ៤ ការងារដដែលៗរបស់អ្នកគ្រប់គ្រង Page គឺ **ផ្សាយ (publish) → កំណត់ពេល (schedule) → ច្រើន Page (multi-page) → ឆ្លើយ comment (automation)** ហើយយក Telegram មកជាផ្លូវកាត់សម្រាប់ទូរស័ព្ទ។

---

## ៣. ស្ថាបត្យកម្មខ្ពស់ (High-level architecture)

```
 អ្នកប្រើ (Browser / Telegram Mini App)
        │
        ▼
 [Frontend Dashboard]  Next.js / React + Tailwind (PWA)
        │  HTTPS
        ▼
 [Backend API]  NestJS (Node) ឬ FastAPI (Python)
   ├─ Auth Module        (Facebook OAuth, session/JWT)
   ├─ Meta Token Vault   (token អ៊ិនគ្រីប; refresh job)
   ├─ Pages Module       (បញ្ជី Page, សិទ្ធិ, status)
   ├─ Composer Module    (draft, caption, first comment, media)
   ├─ Scheduler Module   (queue + worker ផ្សាយតាមម៉ោង)
   ├─ Comments Engine    (webhook receiver, rules matcher, replier)
   ├─ Billing Module     (plans, trial, ABA/Bakong callback)
   └─ Admin/Audit Module (logs, usage, failed posts)
        │
        ├──► PostgreSQL (users, pages, posts, media, rules, comments, subscriptions)
        ├──► Redis + Queue (BullMQ/Celery) — delayed jobs, retries
        ├──► Object Storage (S3/R2) — រូប/វីដេអូ
        ├──► Meta Graph API (publish posts, stories, comment replies; webhook)
        ├──► ABA PayWay / Bakong KHQR (payment)
        └► Telegram Bot API + WebApp (grammY)
```

**លំហូរស្នូល (happy path)**

1. អ្នកប្រើចូល (Login with Facebook) → OAuth redirect → ទទួល access token ខ្លី (short-lived)។
2. ប្ដូរជា long-lived token រក្សាទុកក្នុង DB ដោយ **អ៊ិនគ្រីប** (មិនដែលផ្ទុកពាក្យសម្ងាត់ Facebook ឡើយ)។
3. App ក្រៅ `/me/accounts` ដើម្បីបញ្ជី Pages និង Page access token។
4. អ្នកបង្កើត Post (draft) → ជ្រើស Pages → ផ្សាយឥឡូវ ឬកំណត់ពេល (scheduled)។
5. Worker យក job តាមម៉ោង ហៅ Graph API `/{page-id}/feed` (អត្ថបទ/រូប) ឬ `/{page-id}/videos` (វីដេអូ)។
6. Meta ផ្ញើ webhook `comments` មក endpoint របស់ App → Rule engine ផ្គូផ្គងពាក្យគន្លឹះ → ហៅ API ឆ្លើយ comment។
7. Billing៖ trial ១៤ ថ្ងៃដោយស្វ័យប្រវត្តិ; ថ្ងៃផុត trial ពិនិត្យការបង់ប្រាក់តាម callback របស់ ABA/Bakong។

---

## ៤. ផែនការបង្កើត MVP (Build roadmap)

### ៤.1 តំណាក់កាល (ពេលវេលាប្រហាក់ប្រហែលសម្រាប់ក្រុមតូច ១–២ នាក់ full-stack)

| ដំណាក់កាល | រយៈពេល | គោលដៅ (feature scope) |
|---|---|---|
| **Phase 0 — គ្រឹះ** | សប្ដាហ៍ ១–២ | Meta Developer App បង្កើតរួច; Facebook OAuth; បញ្ជី Pages; schema DB មូលដ្ឋាន; UI shell + sidebar; ដាក់ស្នើ **App Review** ទាន់ Early (review ចំណាយពេលច្រើន) |
| **Phase 1 — ផ្សាយឥឡូវ** | សប្ដាហ៍ ៣–៥ | Composer Text/Photo; ផ្សាយឥឡូវមួយ Page និងច្រើន Page; media upload; បញ្ជី Post + status (published/failed); comment inbox (read-only) |
| **Phase 2 — កំណត់ពេល + វីដេអូ** | សប្ដាហ៍ ៦–៨ | Scheduler queue; first comment; Video post upload; Story (តាមសិទ្ធិ Meta); media library; edit ខ្នាតតូច (crop/thumbnail) |
| **Phase 3 — ស្វ័យប្រវត្តិ + បង់ប្រាក់** | សប្ដាហ៍ ៩–១១ | Auto-reply rules (keyword/regex/any); webhook + retry; Trial ១៤ ថ្ងៃ; Checkout ABA PayWay/Bakong KHQR; entitlements តាម Plan; privacy & deletion pages |
| **Phase 4 — Telegram + កែលម្អ** | សប្ដាហ៍ ១២–១៤ | Telegram Mini App (Login, Pages, Compose short, view Posts); link import (ជាមួយការពារ ToS); ទិន្នន័យស្ថិតិ (views/comments); team roles; i18n ខ្មែរ/អង់គ្លេស |

> Meta App Review និង Business Verification គួរចាប់ផ្ដើមតាំងពី Phase 0 ព្រោះដំណើរការអនុម័តអាចមានរយៈពេលច្រើនសប្ដាហ៍។

### ៤.2 ជង់បច្ចេកទេសដែលណែនាំ (tech stack, ថ្លៃដើមទាប)

| ស្រទាប់ | ជម្រើសណែនាំ | ហេតុផល |
|---|---|---|
| Frontend | **Next.js (React) + Tailwind CSS + shadcn/ui**; PWA | Ecosystem ធំ, deploy ងាយ, responsive ទូរស័ព្ទ |
| Backend | **NestJS (Node.js)** ឬ **FastAPI (Python)** | ជង់ដូចគ្នាជាមួយ queue; FastAPI ស្រាលនិងឯកសារច្បាស់ |
| Database | **PostgreSQL** (Supabase / Neon / Railway) | Relational ល្អសម្រាប់ users/pages/posts/rules |
| Queue / Scheduler | **BullMQ + Redis** (Upstash) ឬ Celery + Redis | Delayed jobs សម្រាប់ Post ផ្សាយតាមម៉ោង, retry failed |
| Media storage | **Cloudflare R2 / S3-compatible** | ថោក, គ្មាន egress fee; ផ្ទុករូប/វីដេអូ |
| Video processing | ffmpeg.wasm (client) សម្រាប់ crop/blur ខ្នាតតូច; Mux/Cloudflare Stream សម្រាប់ធំ | ចៀសវាង transcoding ខ្លាំងនៅ MVP |
| Meta integration | **Graph API** (version ថ្មីបំផុត), Facebook Login, Webhooks | ផ្លូវការតែមួយគត់ |
| Payment | **ABA PayWay** និង/ឬ **Bakong KHQR** merchant | ទូទាត់ក្នុងស្រុក; មាន callback; ត្រូវផ្ទៀងផ្ទាត់ signature |
| Telegram | **grammY** (Bot API) + **Telegram WebApp SDK** | BotFather bot; WebApp ផ្ទុក dashboard ខាងក្នុង Telegram |
| Hosting | Vercel (frontend) + Railway/Render/VPS (backend worker); domain | ចាប់ផ្ដើម cheap, scale ពេលក្រោយ |

**ថ្លៃហេដ្ឋារចនាសម្ព័ន្ធប្រហាក់ប្រហែល (ដំណាក់កាលដំបូង)**៖ Frontend free–$២០/ខែ; DB $០–២៥/ខែ; Redis $០–១០/ខែ; Storage ថោកតាម volume; domain ~$១៥/ឆ្នាំ; សរុបប្រមាណ **$៣០–៨០/ខែ** មុនមានអតិថិជនច្រើន (ជាតម្លៃប៉ារេទស្សន៍ មិនមែនសម្រង់ផ្លូវការ)។

### ៤.3 គំរូតារាមូលដ្ឋាន (core data model)

- **users** (id, email, password_hash, name, plan_id, trial_ends_at, status, created_at)
- **meta_connections** (id, user_id, fb_user_id, access_token_enc, scopes_json, expires_at, refreshed_at)
- **pages** (id, user_id, page_id, name, category, page_token_enc, status, connected_at)
- **posts** (id, user_id, post_type [text/photo/video/story], caption, first_comment, scheduled_at, status [draft/scheduled/published/failed], external_post_id, error, created_at)
- **post_targets** (id, post_id, page_id, publish_status, external_id, error)
- **media_items** (id, user_id, type, url, thumb_url, duration_sec, source [upload/link], created_at)
- **comment_rules** (id, page_id, name, match_type [keyword/regex/any], keywords_json, reply_text, enabled, trigger_count)
- **comments** (id, page_id, comment_id, post_ref, author_hash, message, received_at, replied_at, rule_id)
- **subscriptions** (id, user_id, plan, status [trial/active/expired/cancelled], current_period_end, provider, payment_ref, amount, currency)
- **audit_logs** (id, user_id, action, object_ref, ip, created_at)

### ៤.4 API groups (គ្រោងរដំបូង)

- Auth: `GET /auth/facebook/start`, `GET /auth/facebook/callback`, `GET /auth/me`
- Pages: `GET /pages`, `POST /pages/connect`, `DELETE /pages/:id`
- Posts: `POST /posts` (draft), `GET /posts`, `POST /posts/:id/publish`, `POST /posts/:id/schedule`
- Media: `POST /media/upload`, `POST /media/import-link`
- Comments: `GET /comments`, `GET/PUT/DELETE /rules`, `POST /webhooks/meta`
- Billing: `GET /plans`, `POST /checkout`, `POST /webhooks/payway`, `GET /subscription`
- Telegram: bot webhook `/tg/update`, WebApp `/tg/webapp/*`

### ៤.5 សិទ្ធិ Meta ដែលត្រូវការ (permissions)

- `pages_show_list` — បញ្ជី Page ដែល admin គ្រប់គ្រង
- `pages_manage_posts` — ផ្សាយ និងកែ Post
- `pages_read_engagement` — អាន comment និង engagement
- `publish_video` — ផ្សាយវីដេអូ (video upload)
- `pages_manage_metadata` — គ្រប់គ្រងការកំណត់មួយចំនួនរបស់ Page
- (ជាជម្រើស) `instagram_manage_posts` បើបន្ថែម IG

**តម្រូវការអនុលោម (Meta)**៖ App Review សម្រាប់សិទ្ធខាងលើ; Business Verification; webhook URL HTTPS ដោយមាន verify token; ចុះឈ្មោះ fields `feed`, `comments`; long-lived tokens; monitoring token expiry; rate-limit throttling និង exponential backoff សម្រាប់ API error។

### ៤.6 ការបង់ប្រាក់ (billing)

- Trial៖ ផ្ដល់ឱ្យដោយស្វ័យប្រវត្តិ ១៤ ថ្ងៃនៅពេលភ្ជាប់ Page ដំបូង; បង្ហាញ countdown និង CTA upgrade។
- Plans ឧទាហរណ៍ទូទៅ៖ Free/Trial (Page ១, post មានកំណត់) · Starter (Page ច្រើន, scheduler) · Pro (auto-reply, video, Telegram)។
- Payment៖ ABA PayWay hosted checkout ឬបង្កើត KHQR (Bakong) ដោយខ្លួន; ផ្ទៀងផ្ទាត់ callback signature; រក្សា payment_ref; កំណត់ entitlement ឱ្យស្របនឹង Plan; គ្រប់គ្រង status expired នៅពេលមិនបន្ត។

### ៤.7 Telegram Mini App

- BotFather បង្កើត bot; WebApp URL ជា HTTPS; ប្រើ `Telegram.WebApp` SDK សម្រាប់ open link, theme, user info។
- ភ្ជាប់ Telegram Login ឬប្រើ token ពី Web dashboard; មុខងារដំបូងគឺមើល Pages, ផ្សាយខ្លី, មើល Post status, ជូនដំណឹង comment ថ្មី (bot notification)។

---

## ៥. ភាពជោគជ័យរបស់ឃ្លីបផ្សព្វផ្សាយ (វីដេអូសាកល្បងគំរូ)

ឃ្លីប TikTok របស់គណនីនេះមានលក្ខណៈជា **demo-tutorial** (វីដេអូបង្ហាញមុខងារ)។ រចនាប័ទ្មទូទៅនៃវីដេអូប្រភេទនេះ (ផ្អែកលើប្រធានបទដែលបង្ហាញជាសាធារណៈ មិនមែនពិនិត្យស៊ុម)៖

| ពេល | មុខងារនៃឈុត | ខ្លឹមសារធម្មតា |
|---|---|---|
| 0–៣ វិ | Hook (បញ្ហា) | សំណួរ/បញ្ហាដែលអ្នកគ្រប់គ្រង Page ជួប (“ផុសមួយ Pageៗ ហត់ទេ?”, “ឆ្លើយ comment មិនទាន់?") |
| ៣–២៥ វិ | Screen recording បង្ហាញជំហាន | ថតអេក្រង់ App ផ្ទាល់ ពង្រីក (zoom) លើប៊ូតុងសំខាន់ បន្ទាត់ពណ៌គូសបញ្ជាក់ |
| ២៥–៣៥ វិ | លទ្ធផល | បង្ហាញថា “ផ្សាយរួចគ្រប់ Page”, comment ឆ្លើយដោយស្វ័យប្រវត្តិ |
| ៣៥–៤០ វិ | CTA | Trial ១៤ ថ្ងៃឥតគិតថ្លៃ + តំណ cambopost.com |

**ឧបករណ៍ផលិតវីដេអូគំរូនេះ (ទូទៅ)**៖ ថតអេក្រង់ (AZ Screen Recorder / CapCut screen recording / ថតកុំព្យូទ័រកម្មវិធីផ្ទៃតុ) → កែក្នុង **CapCut** (កាត់ឈុតខ្លី ២–៥ វិ, បន្ថែមអក្សរខ្មែរធំៗ, ពង្រីកចំណុចចុច, ពណ៌បន្លិច) → តន្ត្រីផ្ទៃខាងក្រោយកម្រិតស្រុក → បង្ហាញ CTA ចុងឈុត។ ទម្រង់ 9:16, 1080×1920, 30 fps។

---

## ៦. ហានិភ័យ និងច្បាប់ (Risks & compliance)

1. **Meta Platform Terms**៖ អនុញ្ញាតតែសកម្មភាពតាម Graph API; ហាមប្រើពាក្យសម្ងាត់អ្នកប្រើ; ហាម scraping ទំព័រ Facebook; រាប់គោរព rate limit និង error code។
2. **សុវត្ថិភាព token**៖ token ទាំងអស់អ៊ិនគ្រីបនៅពេលផ្ទុក (KMS/encryption at rest); មិនដែលដាក់ក្នុង frontend ឬ log; គ្រប់គ្រង expiry និង refresh ដោយ worker។
3. **Webhook security**៖ ផ្ទៀងផ្ទាត់ signature (X-Hub-Signature) មុនដំណើរការ comment; validate URL; ការពារ replay attack។
4. **តំណទាញវីដេអូពី platform ផ្សេង**៖ ត្រូវគោរព ToS និងកម្មសិទ្ធិបញ្ញា; គួរគាំទ្រតែមាតិកាដែលអ្នកប្រើមានសិទ្ធិ (own uploads, official share, public domain); ជៀសវាងមុខងារទាញរំលោភបំពាន។
5. **ឯកជនភាពទិន្នន័យ**៖ ផ្ដល់ Privacy Policy, Terms និង Data Deletion (គេមានទំព័រទាំងនេះហើយ); កំណត់យកតែទិន្នន័យចាំបាច់; comment author គួរ hash/mask ជាជាងរក្សាអត្តសញ្ញាផ្ទាល់ខ្លួន។
6. **ទូទាត់ប្រាក់**៖ រក្សាប្រវត្តិបង់ប្រាក់ដែលផ្ទៀងផ្ទាត់បាន; គ្រប់គ្រង Refund/expire; កុំរក្សា full card number (ប្រើ gateway token របស់ ABA)។
7. **ខ្លឹមសារសហគមន៍**៖ Auto-reply គួរមានកំណត់ល្បឿន (rate) ជៀសសារ spam ហាមខ្លឹមសារផ្ទុយគោលការណ៍ Facebook Community Standards។
8. **ភាពអាស្រ័យលើ Meta**៖ API ប្រែប្រួលបាន; រចនា adapter layer ឱ្យផ្លាស់ប្តូរកំណែ API បានដោយមិនប៉ះ UI។

---

## ៧. ជម្រើសជំហានបន្ទាប់ (deliverables ខាងមុខ)

1. **Product Requirement Document (PRD) ខ្មែរ** — លម្អិតរាល់អេក្រង់ មុខងារ ច្បាប់គំនិត (business rule) និង edge cases។
2. **Schema + API contract** — តារាង DB លម្អិត ប្រភេទទិន្នន័យ, endpoint list ជាមួយ request/response។
3. **Wireframe / clickable prototype** — ដ្យាក្រាមទំព័រ (Login, Pages, Composer, Schedule, Rules, Billing)។
4. **Roadmap timeline** — Gantt-style ជាមួយអ្នកទទួលខុសត្រូវ និង dependency (Meta review, payment account)។
5. **ឃ្លីបផ្សព្វផ្សាយ** — ស្គ្រីប ២០–៤០ វិនាទី + shot list សម្រាប់ឃ្លីប demo មុខងារដំបូង។

សូមប្រាប់ថាចង់ចាប់ផ្ដើមពីមួយណា (ឧទាហរណ៍ PRD ឬ Prototype) រួចរៀបចំជាភាសាខ្មែរបន្ត។
