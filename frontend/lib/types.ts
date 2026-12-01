/**
 * Strictly client-safe UI data shapes.
 * Never includes encrypted tokens, IVs, tags, or server secrets.
 */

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
export type RuleMatchType = 'keyword_contains' | 'keyword_exact' | 'regex' | 'any';

export interface ClientMetaConnection {
  id: string;
  fb_user_id: string;
  fb_user_name: string | null;
  scopes: string[];
  expires_at: string | null;
  refreshed_at: string;
  status: 'active' | 'expiring_soon' | 'expired' | 'revoked';
}

export interface ClientPage {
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

export interface ClientMediaItem {
  id: string;
  type: 'image' | 'video';
  url: string;
  thumb_url: string | null;
  filename: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
}

export interface ClientPostTarget {
  id: string;
  post_id: string;
  page_id: string;
  publish_status: 'pending' | 'queued' | 'published' | 'failed';
  external_post_id: string | null;
  first_comment_id: string | null;
  error_message: string | null;
  page_name?: string;
  fb_page_id?: string;
}

export interface ClientPost {
  id: string;
  post_type: PostType;
  caption: string;
  first_comment: string | null;
  link_url?: string | null;
  media_ids_json: string[];
  scheduled_at: string | null;
  status: PostStatus;
  retry_count: number;
  created_at: string;
  targets: ClientPostTarget[];
}

export interface ClientCommentRule {
  id: string;
  page_id: string;
  name: string;
  match_type: RuleMatchType;
  keywords_json: string[];
  reply_text: string;
  enabled: boolean;
  trigger_count: number;
  created_at: string;
}

export interface ClientComment {
  id: string;
  page_id: string;
  comment_id: string;
  post_ref: string | null;
  author_hash: string;
  message: string;
  received_at: string;
  replied_at: string | null;
  rule_id: string | null;
  reply_error: string | null;
}

export interface ClientAuditLog {
  id: string;
  action: string;
  object_ref: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ClientAuthMe {
  user: {
    id: string;
    email: string | null;
    name: string;
    avatar_url?: string | null;
    role: 'user' | 'admin';
    plan_status: 'trial' | 'active' | 'expired' | 'cancelled';
    trial_ends_at: string;
    created_at?: string;
  };
  scope: 'web' | 'telegram';
  telegram: {
    linked: boolean;
    username?: string | null;
    notify_published?: boolean;
    notify_failed?: boolean;
    notify_autoreply?: boolean;
  };
  runtimeMode: {
    supabaseConfigured: boolean;
    metaConfigured: boolean;
    storageProvider: string;
  };
}
