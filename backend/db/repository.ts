import crypto from 'node:crypto';
import { getSupabaseAdminClient } from './supabase';
import type {
  AuditLogRow,
  CommentRow,
  CommentRuleRow,
  DataDeletionRequestRow,
  MediaItemRow,
  MetaConnectionRow,
  PageRow,
  PageStatus,
  PostRow,
  PostStatus,
  PostTargetRow,
  PostType,
  PostWithTargets,
  PublishTargetStatus,
  RuleMatchType,
  TelegramLinkRow,
  UserRow,
  WebhookEventRow,
} from './types';
import { hashPasswordScrypt, verifyPasswordScrypt } from '@/lib/security/auth';
import { hashAuthorId } from '@/lib/security/crypto';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/db/repository.ts cannot run in browser bundles.');
}

// ============================================================================
// Empty In-Memory Fallback Store (used ONLY when Supabase env vars are not set)
// Starts 100% empty — ZERO mock users, ZERO fake pages, ZERO dummy posts.
// ============================================================================

interface LocalAuthRecord {
  userId: string;
  email: string;
  passwordHash: string;
}

interface MemoryDb {
  users: Map<string, UserRow>;
  localAuthByEmail: Map<string, LocalAuthRecord>;
  metaConnections: Map<string, MetaConnectionRow>;
  pages: Map<string, PageRow>;
  mediaItems: Map<string, MediaItemRow>;
  posts: Map<string, PostRow>;
  postTargets: Map<string, PostTargetRow>;
  commentRules: Map<string, CommentRuleRow>;
  comments: Map<string, CommentRow>;
  auditLogs: AuditLogRow[];
  telegramLinks: Map<string, TelegramLinkRow>;
  webhookQueue: Map<string, WebhookEventRow>;
  dataDeletionRequests: Map<string, DataDeletionRequestRow>;
}

function createEmptyMemoryDb(): MemoryDb {
  return {
    users: new Map(),
    localAuthByEmail: new Map(),
    metaConnections: new Map(),
    pages: new Map(),
    mediaItems: new Map(),
    posts: new Map(),
    postTargets: new Map(),
    commentRules: new Map(),
    comments: new Map(),
    auditLogs: [],
    telegramLinks: new Map(),
    webhookQueue: new Map(),
    dataDeletionRequests: new Map(),
  };
}

const globalForDb = globalThis as unknown as { __cambopostMemoryDb?: MemoryDb };
function getMemDb(): MemoryDb {
  if (!globalForDb.__cambopostMemoryDb) {
    globalForDb.__cambopostMemoryDb = createEmptyMemoryDb();
  }
  return globalForDb.__cambopostMemoryDb;
}

export function resetMemoryDbForTests(): void {
  globalForDb.__cambopostMemoryDb = createEmptyMemoryDb();
}

// ============================================================================
// Users & Real Auth Profile Sync (Supabase PostgreSQL primary, empty fallback)
// ============================================================================

export async function getUserById(userId: string): Promise<UserRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb.from('users').select('*').eq('id', userId).maybeSingle();
    if (error) throw error;
    return data as UserRow | null;
  }
  return getMemDb().users.get(userId) ?? null;
}

export async function upsertUserProfile(input: {
  id: string;
  email: string | null;
  name: string;
  avatar_url?: string | null;
}): Promise<UserRow> {
  const sb = getSupabaseAdminClient();
  const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;
  if (sb) {
    const existing = await getUserById(input.id);
    if (existing) {
      const { data, error } = await sb
        .from('users')
        .update({
          name: input.name || existing.name,
          email: normalizedEmail ?? existing.email,
          avatar_url: input.avatar_url !== undefined ? input.avatar_url : existing.avatar_url ?? null,
        })
        .eq('id', input.id)
        .select('*')
        .single();
      if (error) throw error;
      return data as UserRow;
    }

    const { data, error } = await sb
      .from('users')
      .upsert(
        {
          id: input.id,
          email: normalizedEmail,
          name: input.name || normalizedEmail?.split('@')[0] || 'Studio Post User',
          avatar_url: input.avatar_url ?? null,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .single();
    if (error) throw error;
    return data as UserRow;
  }

  const db = getMemDb();
  const existing = db.users.get(input.id);
  if (existing) {
    const updated: UserRow = {
      ...existing,
      name: input.name || existing.name,
      email: normalizedEmail ?? existing.email,
      avatar_url: input.avatar_url !== undefined ? input.avatar_url : existing.avatar_url ?? null,
    };
    db.users.set(input.id, updated);
    return updated;
  }

  const created: UserRow = {
    id: input.id,
    email: normalizedEmail,
    name: input.name || normalizedEmail?.split('@')[0] || 'Studio Post User',
    avatar_url: input.avatar_url ?? null,
    role: 'user',
    plan_status: 'trial',
    trial_ends_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    created_at: new Date().toISOString(),
  };
  db.users.set(input.id, created);
  return created;
}

/**
 * Local scrypt-hashed account creation used ONLY when Supabase env vars are not configured yet.
 */
export async function createLocalAuthUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ ok: true; user: UserRow } | { ok: false; error: string }> {
  const db = getMemDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  if (db.localAuthByEmail.has(normalizedEmail)) {
    return {
      ok: false,
      error: 'អ៊ីមែលនេះត្រូវបានចុះឈ្មោះរួចហើយ · An account with this email already exists.',
    };
  }

  const userId = crypto.randomUUID();
  const user: UserRow = {
    id: userId,
    email: normalizedEmail,
    name: input.name.trim(),
    avatar_url: null,
    role: 'user',
    plan_status: 'trial',
    trial_ends_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    created_at: new Date().toISOString(),
  };

  db.users.set(userId, user);
  db.localAuthByEmail.set(normalizedEmail, {
    userId,
    email: normalizedEmail,
    passwordHash: hashPasswordScrypt(input.password),
  });

  return { ok: true, user };
}

/**
 * Local scrypt-hashed login verification used ONLY when Supabase env vars are not configured yet.
 */
export async function authenticateLocalUser(input: {
  email: string;
  password: string;
}): Promise<UserRow | null> {
  const db = getMemDb();
  const normalizedEmail = input.email.trim().toLowerCase();
  const record = db.localAuthByEmail.get(normalizedEmail);
  if (!record) return null;
  if (!verifyPasswordScrypt(input.password, record.passwordHash)) return null;
  return db.users.get(record.userId) ?? null;
}

export async function updateLocalUserPassword(input: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = getMemDb();
  const user = db.users.get(input.userId);
  const emailKey = user?.email?.trim().toLowerCase();
  if (!emailKey) {
    return { ok: false, error: 'រកមិនឃើញគណនី · User account not found.' };
  }
  const record = db.localAuthByEmail.get(emailKey);
  if (!record || !verifyPasswordScrypt(input.currentPassword, record.passwordHash)) {
    return {
      ok: false,
      error: 'ពាក្យសម្ងាត់បច្ចុប្បន្នមិនត្រឹមត្រូវ · Current password is incorrect.',
    };
  }
  db.localAuthByEmail.set(emailKey, {
    ...record,
    passwordHash: hashPasswordScrypt(input.newPassword),
  });
  return { ok: true };
}

export async function upsertMetaConnection(input: {
  user_id: string;
  fb_user_id: string;
  fb_user_name?: string | null;
  access_token_enc: string;
  token_iv: string;
  token_tag: string;
  scopes_json: string[];
  expires_at: string | null;
}): Promise<MetaConnectionRow> {
  const sb = getSupabaseAdminClient();
  const refreshed_at = new Date().toISOString();
  if (sb) {
    const { data, error } = await sb
      .from('meta_connections')
      .upsert(
        {
          user_id: input.user_id,
          fb_user_id: input.fb_user_id,
          fb_user_name: input.fb_user_name ?? null,
          access_token_enc: input.access_token_enc,
          token_iv: input.token_iv,
          token_tag: input.token_tag,
          scopes_json: input.scopes_json,
          expires_at: input.expires_at,
          refreshed_at,
          status: 'active',
        },
        { onConflict: 'user_id,fb_user_id' }
      )
      .select('*')
      .single();
    if (error) throw error;
    return data as MetaConnectionRow;
  }

  const db = getMemDb();
  const existing = Array.from(db.metaConnections.values()).find(
    (c) => c.user_id === input.user_id && c.fb_user_id === input.fb_user_id
  );
  const row: MetaConnectionRow = {
    id: existing?.id ?? crypto.randomUUID(),
    user_id: input.user_id,
    fb_user_id: input.fb_user_id,
    fb_user_name: input.fb_user_name ?? existing?.fb_user_name ?? null,
    access_token_enc: input.access_token_enc,
    token_iv: input.token_iv,
    token_tag: input.token_tag,
    scopes_json: input.scopes_json,
    expires_at: input.expires_at,
    refreshed_at,
    status: 'active',
  };
  db.metaConnections.set(row.id, row);
  return row;
}

export async function listUserMetaConnections(userId: string): Promise<MetaConnectionRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('meta_connections')
      .select('*')
      .eq('user_id', userId)
      .order('refreshed_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as MetaConnectionRow[];
  }
  return Array.from(getMemDb().metaConnections.values())
    .filter((c) => c.user_id === userId)
    .sort((a, b) => b.refreshed_at.localeCompare(a.refreshed_at));
}

export async function deleteMetaConnectionsForUser(
  userId: string,
  connectionId?: string
): Promise<{ deletedConnections: number; disconnectedPages: number }> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    let connQuery = sb.from('meta_connections').delete().eq('user_id', userId);
    if (connectionId) {
      connQuery = connQuery.eq('id', connectionId);
    }
    const { data: deletedConns, error: connErr } = await connQuery.select('id');
    if (connErr) throw connErr;

    // Also check if user has any remaining active meta connections; if none, wipe all stored page tokens
    const remaining = await listUserMetaConnections(userId);
    let disconnectedPages = 0;
    if (remaining.length === 0) {
      const { data: wipedPages, error: pageErr } = await sb
        .from('pages')
        .update({
          page_token_enc: null,
          token_iv: null,
          token_tag: null,
          status: 'disconnected',
        })
        .eq('user_id', userId)
        .select('id');
      if (pageErr) throw pageErr;
      disconnectedPages = wipedPages?.length ?? 0;
    }
    return {
      deletedConnections: deletedConns?.length ?? 0,
      disconnectedPages,
    };
  }

  const db = getMemDb();
  let deletedConnections = 0;
  for (const [id, conn] of db.metaConnections.entries()) {
    if (conn.user_id === userId && (!connectionId || id === connectionId)) {
      db.metaConnections.delete(id);
      deletedConnections += 1;
    }
  }
  const hasRemaining = Array.from(db.metaConnections.values()).some((c) => c.user_id === userId);
  let disconnectedPages = 0;
  if (!hasRemaining) {
    for (const [id, page] of db.pages.entries()) {
      if (page.user_id === userId) {
        db.pages.set(id, {
          ...page,
          page_token_enc: null,
          token_iv: null,
          token_tag: null,
          status: 'disconnected',
        });
        disconnectedPages += 1;
      }
    }
  }
  return { deletedConnections, disconnectedPages };
}

export async function listAllMetaConnections(): Promise<MetaConnectionRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb.from('meta_connections').select('*');
    if (error) throw error;
    return (data ?? []) as MetaConnectionRow[];
  }
  return Array.from(getMemDb().metaConnections.values());
}

export async function updateMetaConnectionStatus(
  connectionId: string,
  status: MetaConnectionRow['status']
): Promise<void> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb
      .from('meta_connections')
      .update({ status })
      .eq('id', connectionId);
    if (error) throw error;
    return;
  }
  const existing = getMemDb().metaConnections.get(connectionId);
  if (existing) {
    getMemDb().metaConnections.set(connectionId, { ...existing, status });
  }
}

export async function listUserPages(userId: string): Promise<PageRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .select('*')
      .eq('user_id', userId)
      .order('connected_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as PageRow[];
  }
  return Array.from(getMemDb().pages.values())
    .filter((p) => p.user_id === userId)
    .sort((a, b) => b.connected_at.localeCompare(a.connected_at));
}

export async function listAllConnectedPages(): Promise<PageRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .select('*')
      .neq('status', 'disconnected');
    if (error) throw error;
    return (data ?? []) as PageRow[];
  }
  return Array.from(getMemDb().pages.values()).filter((p) => p.status !== 'disconnected');
}

export async function getPageForUser(userId: string, pageUuid: string): Promise<PageRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .select('*')
      .eq('id', pageUuid)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return data as PageRow | null;
  }
  const row = getMemDb().pages.get(pageUuid);
  if (!row || row.user_id !== userId) return null;
  return row;
}

export async function getPageByFbPageId(fbPageId: string): Promise<PageRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .select('*')
      .eq('page_id', fbPageId)
      .eq('status', 'connected')
      .maybeSingle();
    if (error) throw error;
    return data as PageRow | null;
  }
  return (
    Array.from(getMemDb().pages.values()).find(
      (p) => p.page_id === fbPageId && p.status === 'connected'
    ) ?? null
  );
}

export async function upsertUserPage(input: {
  id?: string;
  user_id: string;
  page_id: string;
  name: string;
  category: string | null;
  page_token_enc: string;
  token_iv: string;
  token_tag: string;
  status: PageStatus;
}): Promise<PageRow> {
  const sb = getSupabaseAdminClient();
  const connected_at = new Date().toISOString();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .upsert(
        {
          ...(input.id ? { id: input.id } : {}),
          user_id: input.user_id,
          page_id: input.page_id,
          name: input.name,
          category: input.category,
          page_token_enc: input.page_token_enc,
          token_iv: input.token_iv,
          token_tag: input.token_tag,
          status: input.status,
          connected_at,
        },
        { onConflict: 'user_id,page_id' }
      )
      .select('*')
      .single();
    if (error) throw error;
    return data as PageRow;
  }

  const db = getMemDb();
  const existing = Array.from(db.pages.values()).find(
    (p) => p.user_id === input.user_id && p.page_id === input.page_id
  );
  const row: PageRow = {
    id: existing?.id ?? input.id ?? crypto.randomUUID(),
    user_id: input.user_id,
    page_id: input.page_id,
    name: input.name,
    category: input.category,
    page_token_enc: input.page_token_enc,
    token_iv: input.token_iv,
    token_tag: input.token_tag,
    status: input.status,
    banned_words_json: existing?.banned_words_json ?? ['spam', 'scam'],
    max_replies_per_hour: existing?.max_replies_per_hour ?? 20,
    connected_at,
  };
  db.pages.set(row.id, row);
  return row;
}

export async function updatePageStatus(pageUuid: string, status: PageStatus): Promise<void> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb.from('pages').update({ status }).eq('id', pageUuid);
    if (error) throw error;
    return;
  }
  const existing = getMemDb().pages.get(pageUuid);
  if (existing) {
    getMemDb().pages.set(pageUuid, { ...existing, status });
  }
}

export async function updatePageSettingsForUser(
  userId: string,
  pageUuid: string,
  updates: { banned_words_json?: string[]; max_replies_per_hour?: number }
): Promise<PageRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .update(updates)
      .eq('id', pageUuid)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data as PageRow | null;
  }
  const existing = await getPageForUser(userId, pageUuid);
  if (!existing) return null;
  const updated: PageRow = {
    ...existing,
    banned_words_json: updates.banned_words_json ?? existing.banned_words_json,
    max_replies_per_hour: updates.max_replies_per_hour ?? existing.max_replies_per_hour,
  };
  getMemDb().pages.set(pageUuid, updated);
  return updated;
}

/**
 * Cleanly disconnects a Page: wipes encrypted token, IV, and tag, and marks disconnected.
 */
export async function disconnectPageForUser(userId: string, pageUuid: string): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('pages')
      .update({
        page_token_enc: null,
        token_iv: null,
        token_tag: null,
        status: 'disconnected',
      })
      .eq('id', pageUuid)
      .eq('user_id', userId)
      .select('id');
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  }

  const existing = await getPageForUser(userId, pageUuid);
  if (!existing) return false;
  getMemDb().pages.set(pageUuid, {
    ...existing,
    page_token_enc: null,
    token_iv: null,
    token_tag: null,
    status: 'disconnected',
  });
  return true;
}

// ============================================================================
// Media Items
// ============================================================================

export async function createMediaItem(
  input: Omit<MediaItemRow, 'id' | 'created_at'>
): Promise<MediaItemRow> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb.from('media_items').insert(input).select('*').single();
    if (error) throw error;
    return data as MediaItemRow;
  }
  const row: MediaItemRow = {
    id: crypto.randomUUID(),
    ...input,
    created_at: new Date().toISOString(),
  };
  getMemDb().mediaItems.set(row.id, row);
  return row;
}

export async function listUserMedia(userId: string): Promise<MediaItemRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('media_items')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as MediaItemRow[];
  }
  return Array.from(getMemDb().mediaItems.values())
    .filter((m) => m.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function getUserMediaByIds(userId: string, ids: string[]): Promise<MediaItemRow[]> {
  if (ids.length === 0) return [];
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('media_items')
      .select('*')
      .eq('user_id', userId)
      .in('id', ids);
    if (error) throw error;
    return (data ?? []) as MediaItemRow[];
  }
  const set = new Set(ids);
  return Array.from(getMemDb().mediaItems.values()).filter(
    (m) => m.user_id === userId && set.has(m.id)
  );
}

// ============================================================================
// Posts & Post Targets (with Strict Ownership Verification)
// ============================================================================

export async function createPostWithTargets(input: {
  userId: string;
  postType: PostType;
  caption: string;
  firstComment: string | null;
  linkUrl?: string | null;
  mediaIds: string[];
  targetPageIds: string[];
  scheduledAt: string | null;
  status: PostStatus;
}): Promise<PostWithTargets> {
  // Verify user owns EVERY target page (IDOR defense at DB layer too)
  const userPages = await listUserPages(input.userId);
  const ownedPageMap = new Map(userPages.map((p) => [p.id, p]));
  for (const pid of input.targetPageIds) {
    if (!ownedPageMap.has(pid)) {
      throw new Error('FORBIDDEN_PAGE_OWNERSHIP');
    }
  }

  const now = new Date().toISOString();
  const normalizedLink = input.linkUrl?.trim() ? input.linkUrl.trim() : null;
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data: post, error: postErr } = await sb
      .from('posts')
      .insert({
        user_id: input.userId,
        post_type: input.postType,
        caption: input.caption,
        first_comment: input.firstComment,
        link_url: normalizedLink,
        media_ids_json: input.mediaIds,
        scheduled_at: input.scheduledAt,
        status: input.status,
      })
      .select('*')
      .single();
    if (postErr) throw postErr;

    const targetRows = input.targetPageIds.map((pageUuid) => ({
      post_id: (post as PostRow).id,
      page_id: pageUuid,
      publish_status: (input.status === 'scheduled' ? 'queued' : 'pending') as PublishTargetStatus,
    }));

    const { data: targets, error: tgtErr } = await sb
      .from('post_targets')
      .insert(targetRows)
      .select('*');
    if (tgtErr) throw tgtErr;

    return {
      ...(post as PostRow),
      targets: ((targets ?? []) as PostTargetRow[]).map((t) => ({
        ...t,
        page_name: ownedPageMap.get(t.page_id)?.name,
        fb_page_id: ownedPageMap.get(t.page_id)?.page_id,
      })),
    };
  }

  const db = getMemDb();
  const postId = crypto.randomUUID();
  const post: PostRow = {
    id: postId,
    user_id: input.userId,
    post_type: input.postType,
    caption: input.caption,
    first_comment: input.firstComment,
    link_url: normalizedLink,
    media_ids_json: input.mediaIds,
    scheduled_at: input.scheduledAt,
    status: input.status,
    retry_count: 0,
    next_retry_at: null,
    locked_at: null,
    created_at: now,
    updated_at: now,
  };
  db.posts.set(postId, post);

  const targets: Array<PostTargetRow & { page_name?: string; fb_page_id?: string }> = [];
  for (const pageUuid of input.targetPageIds) {
    const target: PostTargetRow = {
      id: crypto.randomUUID(),
      post_id: postId,
      page_id: pageUuid,
      publish_status: input.status === 'scheduled' ? 'queued' : 'pending',
      external_post_id: null,
      first_comment_id: null,
      error_message: null,
      updated_at: now,
    };
    db.postTargets.set(target.id, target);
    targets.push({
      ...target,
      page_name: ownedPageMap.get(pageUuid)?.name,
      fb_page_id: ownedPageMap.get(pageUuid)?.page_id,
    });
  }

  return { ...post, targets };
}

export async function listUserPosts(userId: string): Promise<PostWithTargets[]> {
  const pages = await listUserPages(userId);
  const pageMap = new Map(pages.map((p) => [p.id, p]));

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data: posts, error } = await sb
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;

    const postList = (posts ?? []) as PostRow[];
    if (postList.length === 0) return [];

    const { data: targets, error: tgtErr } = await sb
      .from('post_targets')
      .select('*')
      .in(
        'post_id',
        postList.map((p) => p.id)
      );
    if (tgtErr) throw tgtErr;

    const targetMap = new Map<string, PostTargetRow[]>();
    for (const t of (targets ?? []) as PostTargetRow[]) {
      const arr = targetMap.get(t.post_id) ?? [];
      arr.push(t);
      targetMap.set(t.post_id, arr);
    }

    return postList.map((p) => ({
      ...p,
      targets: (targetMap.get(p.id) ?? []).map((t) => ({
        ...t,
        page_name: pageMap.get(t.page_id)?.name,
        fb_page_id: pageMap.get(t.page_id)?.page_id,
      })),
    }));
  }

  const db = getMemDb();
  const posts = Array.from(db.posts.values())
    .filter((p) => p.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  return posts.map((post) => {
    const targets = Array.from(db.postTargets.values())
      .filter((t) => t.post_id === post.id)
      .map((t) => ({
        ...t,
        page_name: pageMap.get(t.page_id)?.name,
        fb_page_id: pageMap.get(t.page_id)?.page_id,
      }));
    return { ...post, targets };
  });
}

export async function getPostWithTargetsForUser(
  userId: string,
  postId: string
): Promise<PostWithTargets | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data: post, error } = await sb
      .from('posts')
      .select('*')
      .eq('id', postId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    if (!post) return null;

    const { data: targets, error: tgtErr } = await sb
      .from('post_targets')
      .select('*')
      .eq('post_id', postId);
    if (tgtErr) throw tgtErr;

    const pages = await listUserPages(userId);
    const pageMap = new Map(pages.map((p) => [p.id, p]));
    return {
      ...(post as PostRow),
      targets: ((targets ?? []) as PostTargetRow[]).map((t) => ({
        ...t,
        page_name: pageMap.get(t.page_id)?.name,
        fb_page_id: pageMap.get(t.page_id)?.page_id,
      })),
    };
  }

  const db = getMemDb();
  const post = db.posts.get(postId);
  if (!post || post.user_id !== userId) return null;
  const pages = await listUserPages(userId);
  const pageMap = new Map(pages.map((p) => [p.id, p]));
  const targets = Array.from(db.postTargets.values())
    .filter((t) => t.post_id === postId)
    .map((t) => ({
      ...t,
      page_name: pageMap.get(t.page_id)?.name,
      fb_page_id: pageMap.get(t.page_id)?.page_id,
    }));
  return { ...post, targets };
}

export async function updatePostFields(
  postId: string,
  updates: Partial<
    Pick<
      PostRow,
      | 'caption'
      | 'first_comment'
      | 'scheduled_at'
      | 'status'
      | 'retry_count'
      | 'next_retry_at'
      | 'locked_at'
    >
  >
): Promise<PostRow | null> {
  const updated_at = new Date().toISOString();
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('posts')
      .update({ ...updates, updated_at })
      .eq('id', postId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data as PostRow | null;
  }
  const db = getMemDb();
  const existing = db.posts.get(postId);
  if (!existing) return null;
  const next: PostRow = { ...existing, ...updates, updated_at };
  db.posts.set(postId, next);
  return next;
}

export async function updatePostTargetResult(
  targetId: string,
  updates: {
    publish_status: PublishTargetStatus;
    external_post_id?: string | null;
    first_comment_id?: string | null;
    error_message?: string | null;
  }
): Promise<void> {
  const updated_at = new Date().toISOString();
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb
      .from('post_targets')
      .update({ ...updates, updated_at })
      .eq('id', targetId);
    if (error) throw error;
    return;
  }
  const db = getMemDb();
  const existing = db.postTargets.get(targetId);
  if (existing) {
    db.postTargets.set(targetId, {
      ...existing,
      publish_status: updates.publish_status,
      external_post_id:
        updates.external_post_id !== undefined ? updates.external_post_id : existing.external_post_id,
      first_comment_id:
        updates.first_comment_id !== undefined ? updates.first_comment_id : existing.first_comment_id,
      error_message:
        updates.error_message !== undefined ? updates.error_message : existing.error_message,
      updated_at,
    });
  }
}

export async function replacePostTargets(
  userId: string,
  postId: string,
  pageUuids: string[],
  status: PublishTargetStatus
): Promise<void> {
  const userPages = await listUserPages(userId);
  const owned = new Set(userPages.map((p) => p.id));
  for (const pid of pageUuids) {
    if (!owned.has(pid)) throw new Error('FORBIDDEN_PAGE_OWNERSHIP');
  }

  const sb = getSupabaseAdminClient();
  if (sb) {
    await sb.from('post_targets').delete().eq('post_id', postId);
    const { error } = await sb.from('post_targets').insert(
      pageUuids.map((page_id) => ({
        post_id: postId,
        page_id,
        publish_status: status,
      }))
    );
    if (error) throw error;
    return;
  }

  const db = getMemDb();
  for (const [id, t] of db.postTargets.entries()) {
    if (t.post_id === postId) db.postTargets.delete(id);
  }
  const now = new Date().toISOString();
  for (const page_id of pageUuids) {
    const row: PostTargetRow = {
      id: crypto.randomUUID(),
      post_id: postId,
      page_id,
      publish_status: status,
      external_post_id: null,
      first_comment_id: null,
      error_message: null,
      updated_at: now,
    };
    db.postTargets.set(row.id, row);
  }
}

/**
 * Deletes a post (and its post_targets via cascade) strictly owned by `userId`.
 */
export async function deletePostForUser(userId: string, postId: string): Promise<boolean> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('posts')
      .delete()
      .eq('id', postId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  }

  const db = getMemDb();
  const existing = db.posts.get(postId);
  if (!existing || existing.user_id !== userId) return false;
  db.posts.delete(postId);
  for (const [tid, t] of db.postTargets.entries()) {
    if (t.post_id === postId) db.postTargets.delete(tid);
  }
  return true;
}

/**
 * Atomically claims due scheduled posts using PostgreSQL `FOR UPDATE SKIP LOCKED` RPC.
 */
export async function claimDueScheduledPosts(limit = 10): Promise<PostRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb.rpc('claim_due_scheduled_posts', { p_limit: limit });
    if (error) throw error;
    return (data ?? []) as PostRow[];
  }

  const db = getMemDb();
  const nowMs = Date.now();
  const claimed: PostRow[] = [];
  for (const post of db.posts.values()) {
    if (claimed.length >= limit) break;
    if (post.status !== 'scheduled' || !post.scheduled_at) continue;
    const dueMs = new Date(post.scheduled_at).getTime();
    const retryMs = post.next_retry_at ? new Date(post.next_retry_at).getTime() : 0;
    if (dueMs <= nowMs && retryMs <= nowMs) {
      const updated: PostRow = {
        ...post,
        status: 'processing',
        locked_at: new Date(nowMs).toISOString(),
        updated_at: new Date(nowMs).toISOString(),
      };
      db.posts.set(post.id, updated);
      claimed.push(updated);
    }
  }
  return claimed;
}

// ============================================================================
// Comment Rules & Comment Inbox
// ============================================================================

export async function listRulesForUser(userId: string): Promise<CommentRuleRow[]> {
  const pages = await listUserPages(userId);
  const pageIds = pages.map((p) => p.id);
  if (pageIds.length === 0) return [];

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('comment_rules')
      .select('*')
      .in('page_id', pageIds)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as CommentRuleRow[];
  }

  const set = new Set(pageIds);
  return Array.from(getMemDb().commentRules.values())
    .filter((r) => set.has(r.page_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function listEnabledRulesForPage(pageUuid: string): Promise<CommentRuleRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('comment_rules')
      .select('*')
      .eq('page_id', pageUuid)
      .eq('enabled', true)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data ?? []) as CommentRuleRow[];
  }
  return Array.from(getMemDb().commentRules.values()).filter(
    (r) => r.page_id === pageUuid && r.enabled
  );
}

export async function createRuleForUser(
  userId: string,
  input: {
    page_id: string;
    name: string;
    match_type: RuleMatchType;
    keywords_json: string[];
    reply_text: string;
    enabled: boolean;
  }
): Promise<CommentRuleRow | null> {
  const ownedPage = await getPageForUser(userId, input.page_id);
  if (!ownedPage) return null;

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb.from('comment_rules').insert(input).select('*').single();
    if (error) throw error;
    return data as CommentRuleRow;
  }
  const row: CommentRuleRow = {
    id: crypto.randomUUID(),
    ...input,
    trigger_count: 0,
    created_at: new Date().toISOString(),
  };
  getMemDb().commentRules.set(row.id, row);
  return row;
}

export async function updateRuleForUser(
  userId: string,
  ruleId: string,
  updates: Partial<Pick<CommentRuleRow, 'name' | 'match_type' | 'keywords_json' | 'reply_text' | 'enabled'>>
): Promise<CommentRuleRow | null> {
  const userRules = await listRulesForUser(userId);
  const existing = userRules.find((r) => r.id === ruleId);
  if (!existing) return null;

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('comment_rules')
      .update(updates)
      .eq('id', ruleId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data as CommentRuleRow | null;
  }
  const updated: CommentRuleRow = { ...existing, ...updates };
  getMemDb().commentRules.set(ruleId, updated);
  return updated;
}

export async function deleteRuleForUser(userId: string, ruleId: string): Promise<boolean> {
  const userRules = await listRulesForUser(userId);
  if (!userRules.some((r) => r.id === ruleId)) return false;

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb.from('comment_rules').delete().eq('id', ruleId);
    if (error) throw error;
    return true;
  }
  return getMemDb().commentRules.delete(ruleId);
}

export async function incrementRuleTriggerCount(ruleId: string): Promise<void> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb.rpc('increment_rule_trigger_count', { p_rule_id: ruleId });
    if (error) throw error;
    return;
  }
  const rule = getMemDb().commentRules.get(ruleId);
  if (rule) {
    getMemDb().commentRules.set(ruleId, { ...rule, trigger_count: rule.trigger_count + 1 });
  }
}

export async function listCommentsForUser(userId: string): Promise<CommentRow[]> {
  const pages = await listUserPages(userId);
  const pageIds = pages.map((p) => p.id);
  if (pageIds.length === 0) return [];

  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('comments')
      .select('*')
      .in('page_id', pageIds)
      .order('received_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as CommentRow[];
  }
  const set = new Set(pageIds);
  return Array.from(getMemDb().comments.values())
    .filter((c) => set.has(c.page_id))
    .sort((a, b) => b.received_at.localeCompare(a.received_at));
}

export async function getCommentByExternalId(commentId: string): Promise<CommentRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('comments')
      .select('*')
      .eq('comment_id', commentId)
      .maybeSingle();
    if (error) throw error;
    return data as CommentRow | null;
  }
  return (
    Array.from(getMemDb().comments.values()).find((c) => c.comment_id === commentId) ?? null
  );
}

export async function insertComment(input: {
  page_id: string;
  comment_id: string;
  post_ref: string | null;
  author_hash: string;
  message: string;
}): Promise<CommentRow> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('comments')
      .upsert(input, { onConflict: 'comment_id' })
      .select('*')
      .single();
    if (error) throw error;
    return data as CommentRow;
  }
  const existing = await getCommentByExternalId(input.comment_id);
  if (existing) return existing;
  const row: CommentRow = {
    id: crypto.randomUUID(),
    ...input,
    received_at: new Date().toISOString(),
    replied_at: null,
    rule_id: null,
    reply_error: null,
  };
  getMemDb().comments.set(row.id, row);
  return row;
}

export async function markCommentReplied(
  commentRowId: string,
  ruleId: string,
  replyError?: string | null
): Promise<void> {
  const replied_at = replyError ? null : new Date().toISOString();
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb
      .from('comments')
      .update({ replied_at, rule_id: ruleId, reply_error: replyError ?? null })
      .eq('id', commentRowId);
    if (error) throw error;
    return;
  }
  const existing = getMemDb().comments.get(commentRowId);
  if (existing) {
    getMemDb().comments.set(commentRowId, {
      ...existing,
      replied_at,
      rule_id: ruleId,
      reply_error: replyError ?? null,
    });
  }
}

export async function countPageRepliesInLastHour(pageUuid: string): Promise<number> {
  const oneHourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { count, error } = await sb
      .from('comments')
      .select('id', { count: 'exact', head: true })
      .eq('page_id', pageUuid)
      .not('replied_at', 'is', null)
      .gte('replied_at', oneHourAgo);
    if (error) throw error;
    return count ?? 0;
  }
  return Array.from(getMemDb().comments.values()).filter(
    (c) => c.page_id === pageUuid && c.replied_at && c.replied_at >= oneHourAgo
  ).length;
}

// ============================================================================
// Webhook Events Queue
// ============================================================================

export async function enqueueWebhookEvent(input: {
  event_key: string;
  fb_page_id: string;
  payload_json: Record<string, unknown>;
  available_at?: string;
}): Promise<WebhookEventRow | null> {
  const available_at = input.available_at ?? new Date().toISOString();
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('webhook_events_queue')
      .upsert(
        {
          event_key: input.event_key,
          fb_page_id: input.fb_page_id,
          payload_json: input.payload_json,
          available_at,
          status: 'pending',
        },
        { onConflict: 'event_key', ignoreDuplicates: true }
      )
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data as WebhookEventRow | null;
  }
  const db = getMemDb();
  const dup = Array.from(db.webhookQueue.values()).find((e) => e.event_key === input.event_key);
  if (dup) return null;
  const row: WebhookEventRow = {
    id: crypto.randomUUID(),
    event_key: input.event_key,
    fb_page_id: input.fb_page_id,
    payload_json: input.payload_json,
    status: 'pending',
    attempts: 0,
    available_at,
    error_message: null,
    created_at: new Date().toISOString(),
  };
  db.webhookQueue.set(row.id, row);
  return row;
}

export async function claimPendingWebhookEvents(limit = 20): Promise<WebhookEventRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb.rpc('claim_pending_webhook_events', { p_limit: limit });
    if (error) throw error;
    return (data ?? []) as WebhookEventRow[];
  }
  const nowIso = new Date().toISOString();
  const claimed: WebhookEventRow[] = [];
  for (const item of getMemDb().webhookQueue.values()) {
    if (claimed.length >= limit) break;
    if (item.status === 'pending' && item.available_at <= nowIso) {
      const updated: WebhookEventRow = {
        ...item,
        status: 'processing',
        attempts: item.attempts + 1,
      };
      getMemDb().webhookQueue.set(item.id, updated);
      claimed.push(updated);
    }
  }
  return claimed;
}

export async function finishWebhookEvent(
  eventId: string,
  status: 'done' | 'failed',
  errorMessage?: string | null
): Promise<void> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    await sb
      .from('webhook_events_queue')
      .update({ status, error_message: errorMessage ?? null })
      .eq('id', eventId);
    return;
  }
  const item = getMemDb().webhookQueue.get(eventId);
  if (item) {
    getMemDb().webhookQueue.set(eventId, {
      ...item,
      status,
      error_message: errorMessage ?? null,
    });
  }
}

// ============================================================================
// Audit Logs, Telegram Links & Data Deletion
// ============================================================================

export async function insertAuditLog(input: {
  user_id: string | null;
  action: string;
  object_ref: string | null;
  ip_address: string | null;
  metadata: Record<string, unknown>;
}): Promise<void> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error } = await sb.from('audit_logs').insert(input);
    if (error) console.error('[audit] failed to write audit log:', error.message);
    return;
  }
  getMemDb().auditLogs.unshift({
    id: crypto.randomUUID(),
    ...input,
    created_at: new Date().toISOString(),
  });
  if (getMemDb().auditLogs.length > 500) {
    getMemDb().auditLogs.length = 500;
  }
}

export async function listAuditLogsForUser(userId: string): Promise<AuditLogRow[]> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('audit_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw error;
    return (data ?? []) as AuditLogRow[];
  }
  return getMemDb().auditLogs.filter((l) => l.user_id === userId).slice(0, 100);
}

export async function getTelegramLinkForUser(userId: string): Promise<TelegramLinkRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('telegram_links')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return data as TelegramLinkRow | null;
  }
  return getMemDb().telegramLinks.get(userId) ?? null;
}

export async function getTelegramLinkByTgUserId(
  telegramUserId: number
): Promise<TelegramLinkRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('telegram_links')
      .select('*')
      .eq('telegram_user_id', telegramUserId)
      .maybeSingle();
    if (error) throw error;
    return data as TelegramLinkRow | null;
  }
  return (
    Array.from(getMemDb().telegramLinks.values()).find(
      (l) => l.telegram_user_id === telegramUserId
    ) ?? null
  );
}

export async function upsertTelegramLink(input: {
  user_id: string;
  telegram_user_id: number;
  chat_id: number;
  username: string | null;
}): Promise<TelegramLinkRow> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('telegram_links')
      .upsert(input, { onConflict: 'user_id' })
      .select('*')
      .single();
    if (error) throw error;
    return data as TelegramLinkRow;
  }
  const existing = getMemDb().telegramLinks.get(input.user_id);
  const row: TelegramLinkRow = {
    id: existing?.id ?? crypto.randomUUID(),
    user_id: input.user_id,
    telegram_user_id: input.telegram_user_id,
    chat_id: input.chat_id,
    username: input.username,
    notify_published: existing?.notify_published ?? true,
    notify_failed: existing?.notify_failed ?? true,
    notify_autoreply: existing?.notify_autoreply ?? true,
    linked_at: new Date().toISOString(),
  };
  getMemDb().telegramLinks.set(input.user_id, row);
  return row;
}

export async function updateTelegramPrefs(
  userId: string,
  prefs: {
    notify_published?: boolean;
    notify_failed?: boolean;
    notify_autoreply?: boolean;
  }
): Promise<TelegramLinkRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('telegram_links')
      .update(prefs)
      .eq('user_id', userId)
      .select('*')
      .maybeSingle();
    if (error) throw error;
    return data as TelegramLinkRow | null;
  }
  const existing = getMemDb().telegramLinks.get(userId);
  if (!existing) return null;
  const updated: TelegramLinkRow = { ...existing, ...prefs };
  getMemDb().telegramLinks.set(userId, updated);
  return updated;
}

/**
 * Deletes all stored Meta tokens and data for a Facebook user ID (Meta Data Deletion Callback).
 */
export async function executeMetaDataDeletion(
  fbUserId: string,
  confirmationCode: string
): Promise<{ deletedUsers: number; request: DataDeletionRequestRow }> {
  const fbUserHash = hashAuthorId(fbUserId);
  const now = new Date().toISOString();
  const sb = getSupabaseAdminClient();

  if (sb) {
    const { data: conns } = await sb
      .from('meta_connections')
      .select('user_id')
      .eq('fb_user_id', fbUserId);

    const userIds = Array.from(new Set((conns ?? []).map((c: { user_id: string }) => c.user_id)));

    for (const uid of userIds) {
      await sb.from('meta_connections').delete().eq('user_id', uid);
      await sb
        .from('pages')
        .update({
          page_token_enc: null,
          token_iv: null,
          token_tag: null,
          status: 'disconnected',
        })
        .eq('user_id', uid);
      await sb.from('pages').delete().eq('user_id', uid);
      await sb.from('posts').delete().eq('user_id', uid);
      await sb.from('media_items').delete().eq('user_id', uid);
      await sb.from('telegram_links').delete().eq('user_id', uid);
    }

    const { data: reqRow, error } = await sb
      .from('data_deletion_requests')
      .insert({
        confirmation_code: confirmationCode,
        fb_user_id_hash: fbUserHash,
        status: 'completed',
        completed_at: now,
      })
      .select('*')
      .single();
    if (error) throw error;
    return { deletedUsers: userIds.length, request: reqRow as DataDeletionRequestRow };
  }

  const db = getMemDb();
  const matchedUserIds = new Set<string>();
  for (const [id, conn] of db.metaConnections.entries()) {
    if (conn.fb_user_id === fbUserId) {
      matchedUserIds.add(conn.user_id);
      db.metaConnections.delete(id);
    }
  }
  for (const [id, page] of db.pages.entries()) {
    if (matchedUserIds.has(page.user_id)) db.pages.delete(id);
  }
  for (const [id, post] of db.posts.entries()) {
    if (matchedUserIds.has(post.user_id)) db.posts.delete(id);
  }
  for (const [id, media] of db.mediaItems.entries()) {
    if (matchedUserIds.has(media.user_id)) db.mediaItems.delete(id);
  }
  for (const uid of matchedUserIds) {
    db.telegramLinks.delete(uid);
  }

  const request: DataDeletionRequestRow = {
    id: crypto.randomUUID(),
    confirmation_code: confirmationCode,
    fb_user_id_hash: fbUserHash,
    status: 'completed',
    requested_at: now,
    completed_at: now,
  };
  db.dataDeletionRequests.set(confirmationCode, request);
  return { deletedUsers: matchedUserIds.size, request };
}

export async function getDataDeletionStatus(
  confirmationCode: string
): Promise<DataDeletionRequestRow | null> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { data, error } = await sb
      .from('data_deletion_requests')
      .select('*')
      .eq('confirmation_code', confirmationCode)
      .maybeSingle();
    if (error) throw error;
    return data as DataDeletionRequestRow | null;
  }
  return getMemDb().dataDeletionRequests.get(confirmationCode) ?? null;
}
