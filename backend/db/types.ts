export type UserRole = 'user' | 'admin';
export type PlanStatus = 'trial' | 'active' | 'expired' | 'cancelled';
export type MetaConnectionStatus = 'active' | 'expiring_soon' | 'expired' | 'revoked';
export type PageStatus = 'connected' | 'permission_issue' | 'expired' | 'disconnected';
export type PostType = 'text' | 'photo' | 'video' | 'story';
export type PostStatus =
  | 'draft'
  | 'scheduled'
  | 'processing'
  | 'published'
  | 'partial_failed'
  | 'failed'
  | 'paused'
  | 'cancelled';
export type PublishTargetStatus = 'pending' | 'queued' | 'published' | 'failed';
export type MediaType = 'image' | 'video';
export type RuleMatchType = 'keyword_contains' | 'keyword_exact' | 'regex' | 'any';
export type WebhookQueueStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface UserRow {
  id: string;
  email: string | null;
  name: string;
  avatar_url?: string | null;
  role: UserRole;
  plan_status: PlanStatus;
  trial_ends_at: string;
  created_at: string;
}

export interface MetaConnectionRow {
  id: string;
  user_id: string;
  fb_user_id: string;
  fb_user_name?: string | null;
  access_token_enc: string;
  token_iv: string;
  token_tag: string;
  scopes_json: string[];
  expires_at: string | null;
  refreshed_at: string;
  status: MetaConnectionStatus;
}

/**
 * Client-safe Facebook OAuth Account DTO — NEVER exposes encrypted tokens, IVs, or auth tags.
 */
export interface PublicMetaConnection {
  id: string;
  fb_user_id: string;
  fb_user_name: string | null;
  scopes: string[];
  expires_at: string | null;
  refreshed_at: string;
  status: MetaConnectionStatus;
}

export interface PageRow {
  id: string;
  user_id: string;
  page_id: string;
  name: string;
  category: string | null;
  page_token_enc: string | null;
  token_iv: string | null;
  token_tag: string | null;
  status: PageStatus;
  banned_words_json: string[];
  max_replies_per_hour: number;
  connected_at: string;
}

/**
 * Client-safe Page DTO — NEVER exposes encrypted tokens, IVs, or auth tags.
 */
export interface PublicPage {
  id: string;
  page_id: string;
  name: string;
  category: string | null;
  status: PageStatus;
  banned_words: string[];
  max_replies_per_hour: number;
  connected_at: string;
  has_token: boolean;
}

export interface MediaItemRow {
  id: string;
  user_id: string;
  type: MediaType;
  url: string;
  thumb_url: string | null;
  filename: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  storage_path: string | null;
  created_at: string;
}

export interface PostRow {
  id: string;
  user_id: string;
  post_type: PostType;
  caption: string;
  first_comment: string | null;
  link_url?: string | null;
  media_ids_json: string[];
  scheduled_at: string | null;
  status: PostStatus;
  retry_count: number;
  next_retry_at: string | null;
  locked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PostTargetRow {
  id: string;
  post_id: string;
  page_id: string; // references pages.id (UUID)
  publish_status: PublishTargetStatus;
  external_post_id: string | null;
  first_comment_id: string | null;
  error_message: string | null;
  updated_at: string;
}

export interface PostWithTargets extends PostRow {
  targets: Array<PostTargetRow & { page_name?: string; fb_page_id?: string }>;
  media_items?: MediaItemRow[];
}

export interface CommentRuleRow {
  id: string;
  page_id: string; // references pages.id (UUID)
  name: string;
  match_type: RuleMatchType;
  keywords_json: string[];
  reply_text: string;
  enabled: boolean;
  trigger_count: number;
  created_at: string;
}

export interface CommentRow {
  id: string;
  page_id: string; // references pages.id (UUID)
  comment_id: string;
  post_ref: string | null;
  author_hash: string;
  message: string;
  received_at: string;
  replied_at: string | null;
  rule_id: string | null;
  reply_error: string | null;
}

export interface AuditLogRow {
  id: string;
  user_id: string | null;
  action: string;
  object_ref: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface TelegramLinkRow {
  id: string;
  user_id: string;
  telegram_user_id: number;
  chat_id: number;
  username: string | null;
  notify_published: boolean;
  notify_failed: boolean;
  notify_autoreply: boolean;
  linked_at: string;
}

export interface WebhookEventRow {
  id: string;
  event_key: string;
  fb_page_id: string;
  payload_json: Record<string, unknown>;
  status: WebhookQueueStatus;
  attempts: number;
  available_at: string;
  error_message: string | null;
  created_at: string;
}

export interface DataDeletionRequestRow {
  id: string;
  confirmation_code: string;
  fb_user_id_hash: string;
  status: 'pending' | 'completed' | 'failed';
  requested_at: string;
  completed_at: string | null;
}

export function toPublicPage(row: PageRow): PublicPage {
  return {
    id: row.id,
    page_id: row.page_id,
    name: row.name,
    category: row.category,
    status: row.status,
    banned_words: Array.isArray(row.banned_words_json) ? row.banned_words_json : [],
    max_replies_per_hour: row.max_replies_per_hour ?? 20,
    connected_at: row.connected_at,
    has_token: Boolean(row.page_token_enc && row.token_iv && row.token_tag),
  };
}

export function toPublicMetaConnection(row: MetaConnectionRow): PublicMetaConnection {
  return {
    id: row.id,
    fb_user_id: row.fb_user_id,
    fb_user_name: row.fb_user_name ?? null,
    scopes: Array.isArray(row.scopes_json) ? row.scopes_json : [],
    expires_at: row.expires_at,
    refreshed_at: row.refreshed_at,
    status: row.status,
  };
}
