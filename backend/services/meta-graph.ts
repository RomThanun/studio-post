import { getServerEnv } from '@/lib/security/env';
import type { PostType } from '@/backend/db/types';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/services/meta-graph.ts cannot run in browser bundles.');
}

export const REQUIRED_META_SCOPES = [
  'pages_show_list',
  'pages_manage_posts',
  'pages_read_engagement',
  'publish_video',
  'pages_manage_metadata',
] as const;

export class MetaGraphError extends Error {
  readonly code: number;
  readonly subcode?: number;
  readonly httpStatus: number;
  readonly isRetryable: boolean;
  readonly isAuthError: boolean;
  readonly isRateLimit: boolean;

  constructor(params: {
    message: string;
    code: number;
    subcode?: number;
    httpStatus: number;
  }) {
    super(params.message);
    this.name = 'MetaGraphError';
    this.code = params.code;
    this.subcode = params.subcode;
    this.httpStatus = params.httpStatus;

    // Official Meta Graph API error codes:
    // 4, 17, 32, 613 = rate limiting; 1, 2 = temporary server error; 190 = expired/invalid token
    this.isRateLimit = [4, 17, 32, 613].includes(params.code) || params.httpStatus === 429;
    this.isAuthError = params.code === 190 || params.code === 10 || params.code === 200;
    this.isRetryable =
      this.isRateLimit || [1, 2].includes(params.code) || params.httpStatus >= 500;
  }
}

export interface MetaRateUsage {
  callCountPct: number;
  totalCpuPct: number;
  totalTimePct: number;
}

export interface ManagedFacebookPage {
  id: string;
  name: string;
  category?: string;
  access_token: string;
  tasks?: string[];
}

export interface TokenDebugInfo {
  is_valid: boolean;
  expires_at?: number;
  scopes?: string[];
  error_message?: string;
}

function graphBaseUrl(): string {
  const { metaGraphVersion } = getServerEnv();
  return `https://graph.facebook.com/${metaGraphVersion}`;
}

export function isMetaConfigured(): boolean {
  const env = getServerEnv();
  return (
    Boolean(env.metaAppId) &&
    Boolean(env.metaAppSecret) &&
    !env.metaAppId.includes('your-meta-app-id') &&
    !env.metaAppSecret.includes('your-meta-app-secret')
  );
}

/**
 * Builds the official Meta OAuth 2.0 Authorization URL with exact required scopes.
 */
export function buildFacebookOAuthUrl(state: string, redirectUri?: string): string {
  const env = getServerEnv();
  const url = new URL(`https://www.facebook.com/${env.metaGraphVersion}/dialog/oauth`);
  url.searchParams.set('client_id', env.metaAppId);
  url.searchParams.set('redirect_uri', redirectUri || env.metaOAuthRedirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', REQUIRED_META_SCOPES.join(','));
  url.searchParams.set('auth_type', 'rerequest');
  return url.toString();
}

function parseUsageHeader(raw: string | null): MetaRateUsage | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      call_count?: number;
      total_cputime?: number;
      total_time?: number;
    };
    return {
      callCountPct: parsed.call_count ?? 0,
      totalCpuPct: parsed.total_cputime ?? 0,
      totalTimePct: parsed.total_time ?? 0,
    };
  } catch {
    return null;
  }
}

async function metaFetch<T>(
  url: string,
  init?: RequestInit
): Promise<{ data: T; usage: MetaRateUsage | null }> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  const usage =
    parseUsageHeader(res.headers.get('x-page-usage')) ??
    parseUsageHeader(res.headers.get('x-app-usage'));

  const json = (await res.json().catch(() => ({}))) as {
    error?: { message?: string; code?: number; error_subcode?: number };
  } & T;

  if (!res.ok || json.error) {
    throw new MetaGraphError({
      message: json.error?.message ?? `Meta Graph API request failed with HTTP ${res.status}`,
      code: json.error?.code ?? res.status,
      subcode: json.error?.error_subcode,
      httpStatus: res.status,
    });
  }

  return { data: json, usage };
}

/**
 * Step 2a: Exchange OAuth authorization code for a short-lived user access token.
 */
export async function exchangeCodeForShortLivedToken(
  code: string,
  redirectUri?: string
): Promise<{ access_token: string; expires_in?: number }> {
  const env = getServerEnv();
  const url = new URL(`${graphBaseUrl()}/oauth/access_token`);
  url.searchParams.set('client_id', env.metaAppId);
  url.searchParams.set('client_secret', env.metaAppSecret);
  url.searchParams.set('redirect_uri', redirectUri || env.metaOAuthRedirectUri);
  url.searchParams.set('code', code);

  const { data } = await metaFetch<{ access_token: string; expires_in?: number }>(url.toString());
  return data;
}

/**
 * Step 2b: Immediately exchange short-lived user token for a long-lived (~60-day) user token.
 */
export async function exchangeForLongLivedToken(
  shortLivedToken: string
): Promise<{ access_token: string; expires_in?: number }> {
  const env = getServerEnv();
  const url = new URL(`${graphBaseUrl()}/oauth/access_token`);
  url.searchParams.set('grant_type', 'fb_exchange_token');
  url.searchParams.set('client_id', env.metaAppId);
  url.searchParams.set('client_secret', env.metaAppSecret);
  url.searchParams.set('fb_exchange_token', shortLivedToken);

  const { data } = await metaFetch<{ access_token: string; expires_in?: number }>(url.toString());
  return data;
}

/**
 * Fetches authenticated Facebook user's minimal profile (`id`, `name`, `email`) and granted permissions.
 */
export async function fetchFacebookProfile(userAccessToken: string): Promise<{
  id: string;
  name: string;
  email?: string;
  grantedScopes: string[];
}> {
  const meUrl = new URL(`${graphBaseUrl()}/me`);
  meUrl.searchParams.set('fields', 'id,name,email');
  meUrl.searchParams.set('access_token', userAccessToken);

  const permUrl = new URL(`${graphBaseUrl()}/me/permissions`);
  permUrl.searchParams.set('access_token', userAccessToken);

  const [{ data: me }, { data: perms }] = await Promise.all([
    metaFetch<{ id: string; name: string; email?: string }>(meUrl.toString()),
    metaFetch<{ data?: Array<{ permission: string; status: string }> }>(permUrl.toString()),
  ]);

  const grantedScopes = (perms.data ?? [])
    .filter((p) => p.status === 'granted')
    .map((p) => p.permission);

  return {
    id: me.id,
    name: me.name,
    email: me.email,
    grantedScopes,
  };
}

/**
 * Calls `/me/accounts` with cursor pagination to retrieve all managed Facebook Pages and Page tokens.
 */
export async function fetchManagedPages(userAccessToken: string): Promise<ManagedFacebookPage[]> {
  const pages: ManagedFacebookPage[] = [];
  let nextUrl: string | null = (() => {
    const u = new URL(`${graphBaseUrl()}/me/accounts`);
    u.searchParams.set('fields', 'id,name,category,access_token,tasks');
    u.searchParams.set('limit', '100');
    u.searchParams.set('access_token', userAccessToken);
    return u.toString();
  })();

  let guard = 0;
  while (nextUrl && guard < 20) {
    guard += 1;
    const { data }: {
      data: { data?: ManagedFacebookPage[]; paging?: { next?: string } };
      usage: MetaRateUsage | null;
    } = await metaFetch(nextUrl);

    if (Array.isArray(data.data)) {
      pages.push(...data.data.filter((p) => Boolean(p.id && p.access_token)));
    }
    nextUrl = data.paging?.next ?? null;
  }

  return pages;
}

/**
 * Inspects token validity & expiration using Meta `/debug_token`.
 */
export async function debugAccessToken(inputToken: string): Promise<TokenDebugInfo> {
  const env = getServerEnv();
  const appAccessToken = `${env.metaAppId}|${env.metaAppSecret}`;
  const url = new URL(`${graphBaseUrl()}/debug_token`);
  url.searchParams.set('input_token', inputToken);
  url.searchParams.set('access_token', appAccessToken);

  const { data } = await metaFetch<{
    data: {
      is_valid: boolean;
      expires_at?: number;
      scopes?: string[];
      error?: { message?: string };
    };
  }>(url.toString());

  return {
    is_valid: Boolean(data.data?.is_valid),
    expires_at: data.data?.expires_at,
    scopes: data.data?.scopes,
    error_message: data.data?.error?.message,
  };
}

/**
 * Publishes Text, Photo, Video, or Story to a Facebook Page via Meta Graph API.
 * Page access token is passed strictly in memory and never logged.
 */
export async function publishToFacebookPage(params: {
  fbPageId: string;
  pageAccessToken: string;
  postType: PostType;
  caption: string;
  linkUrl?: string | null;
  mediaUrl?: string | null;
  mediaType?: 'image' | 'video' | null;
}): Promise<{ externalPostId: string; usage: MetaRateUsage | null }> {
  const base = graphBaseUrl();

  if (params.postType === 'text' || (!params.mediaUrl && params.postType !== 'video')) {
    const body = new URLSearchParams({
      message: params.caption,
      access_token: params.pageAccessToken,
    });
    if (params.linkUrl && params.linkUrl.trim().length > 0) {
      body.set('link', params.linkUrl.trim());
    }
    const { data, usage } = await metaFetch<{ id: string }>(
      `${base}/${encodeURIComponent(params.fbPageId)}/feed`,
      { method: 'POST', body }
    );
    return { externalPostId: data.id, usage };
  }

  if (params.postType === 'photo' && params.mediaUrl) {
    const body = new URLSearchParams({
      url: params.mediaUrl,
      caption: params.caption,
      published: 'true',
      access_token: params.pageAccessToken,
    });
    const { data, usage } = await metaFetch<{ id: string; post_id?: string }>(
      `${base}/${encodeURIComponent(params.fbPageId)}/photos`,
      { method: 'POST', body }
    );
    return { externalPostId: data.post_id ?? data.id, usage };
  }

  if (params.postType === 'video' && params.mediaUrl) {
    const body = new URLSearchParams({
      file_url: params.mediaUrl,
      description: params.caption,
      access_token: params.pageAccessToken,
    });
    const { data, usage } = await metaFetch<{ id: string }>(
      `${base}/${encodeURIComponent(params.fbPageId)}/videos`,
      { method: 'POST', body }
    );
    return { externalPostId: data.id, usage };
  }

  if (params.postType === 'story') {
    if (params.mediaType === 'video' && params.mediaUrl) {
      // Meta Page Video Stories start phase
      const startBody = new URLSearchParams({
        upload_phase: 'start',
        access_token: params.pageAccessToken,
      });
      const { data: startData } = await metaFetch<{ video_id: string }>(
        `${base}/${encodeURIComponent(params.fbPageId)}/video_stories`,
        { method: 'POST', body: startBody }
      );
      const finishBody = new URLSearchParams({
        upload_phase: 'finish',
        video_id: startData.video_id,
        file_url: params.mediaUrl,
        access_token: params.pageAccessToken,
      });
      const { data: finishData, usage } = await metaFetch<{ post_id?: string; id?: string }>(
        `${base}/${encodeURIComponent(params.fbPageId)}/video_stories`,
        { method: 'POST', body: finishBody }
      );
      return { externalPostId: finishData.post_id ?? finishData.id ?? startData.video_id, usage };
    }

    if (params.mediaUrl) {
      // Two-step Photo Story: upload unpublished photo -> publish photo_stories
      const uploadBody = new URLSearchParams({
        url: params.mediaUrl,
        published: 'false',
        access_token: params.pageAccessToken,
      });
      const { data: photoData } = await metaFetch<{ id: string }>(
        `${base}/${encodeURIComponent(params.fbPageId)}/photos`,
        { method: 'POST', body: uploadBody }
      );
      const storyBody = new URLSearchParams({
        photo_id: photoData.id,
        access_token: params.pageAccessToken,
      });
      const { data: storyData, usage } = await metaFetch<{ post_id?: string; id?: string }>(
        `${base}/${encodeURIComponent(params.fbPageId)}/photo_stories`,
        { method: 'POST', body: storyBody }
      );
      return { externalPostId: storyData.post_id ?? storyData.id ?? photoData.id, usage };
    }
  }

  throw new MetaGraphError({
    message: `Unsupported postType "${params.postType}" or missing required media asset.`,
    code: 400,
    httpStatus: 400,
  });
}

/**
 * Posts a First Comment on a newly published post OR replies to a specific user comment.
 */
export async function postFacebookComment(params: {
  targetObjectId: string;
  pageAccessToken: string;
  message: string;
}): Promise<{ id: string; usage: MetaRateUsage | null }> {
  const base = graphBaseUrl();
  const body = new URLSearchParams({
    message: params.message,
    access_token: params.pageAccessToken,
  });
  const { data, usage } = await metaFetch<{ id: string }>(
    `${base}/${encodeURIComponent(params.targetObjectId)}/comments`,
    { method: 'POST', body }
  );
  return { id: data.id, usage };
}

/**
 * Creates a real Facebook Live Video session via Meta Graph API `POST /{page-id}/live_videos`
 * and returns the official RTMPS stream_url and stream_key for OBS / streaming encoders.
 */
export async function createFacebookLiveVideo(params: {
  fbPageId: string;
  pageAccessToken: string;
  title: string;
  description?: string;
}): Promise<{
  id: string;
  streamUrl: string;
  secureStreamUrl: string;
  streamKey: string;
  usage: MetaRateUsage | null;
}> {
  const base = graphBaseUrl();
  const body = new URLSearchParams({
    status: 'UNPUBLISHED',
    title: params.title,
    description: params.description ?? '',
    access_token: params.pageAccessToken,
  });

  const { data, usage } = await metaFetch<{
    id: string;
    stream_url?: string;
    secure_stream_url?: string;
  }>(`${base}/${encodeURIComponent(params.fbPageId)}/live_videos`, {
    method: 'POST',
    body,
  });

  const fullUrl = data.secure_stream_url ?? data.stream_url ?? '';
  let serverUrl = 'rtmps://live-api-s.facebook.com:443/rtmp/';
  let streamKey = '';

  if (fullUrl) {
    const rtmpMarker = '/rtmp/';
    const idx = fullUrl.indexOf(rtmpMarker);
    if (idx !== -1) {
      serverUrl = fullUrl.slice(0, idx + rtmpMarker.length);
      streamKey = fullUrl.slice(idx + rtmpMarker.length);
    } else {
      const lastSlash = fullUrl.lastIndexOf('/');
      if (lastSlash !== -1) {
        serverUrl = fullUrl.slice(0, lastSlash + 1);
        streamKey = fullUrl.slice(lastSlash + 1);
      } else {
        streamKey = fullUrl;
      }
    }
  }

  return {
    id: data.id,
    streamUrl: serverUrl,
    secureStreamUrl: fullUrl || serverUrl,
    streamKey,
    usage,
  };
}

export interface ManagedAdAccount {
  id: string;
  account_id: string;
  name: string;
  currency: string;
  status: string;
}

/**
 * Fetches Facebook Ad Accounts for Power Editor (PE) via Meta Graph API `/me/adaccounts`.
 */
export async function fetchFacebookAdAccounts(
  userAccessToken: string
): Promise<ManagedAdAccount[]> {
  const url = new URL(`${graphBaseUrl()}/me/adaccounts`);
  url.searchParams.set('fields', 'id,account_id,name,account_status,currency');
  url.searchParams.set('limit', '50');
  url.searchParams.set('access_token', userAccessToken);

  const { data } = await metaFetch<{
    data?: Array<{
      id: string;
      account_id?: string;
      name?: string;
      account_status?: number;
      currency?: string;
    }>;
  }>(url.toString());

  return (data.data ?? []).map((acct) => ({
    id: acct.id,
    account_id: acct.account_id ?? acct.id.replace(/^act_/, ''),
    name: acct.name || acct.id,
    currency: acct.currency ?? 'USD',
    status: acct.account_status === 1 ? 'Active' : 'Inactive',
  }));
}

/**
 * Deletes a published post from Facebook via Meta Graph API `DELETE /{external-post-id}`.
 */
export async function deleteFacebookPost(params: {
  externalPostId: string;
  pageAccessToken: string;
}): Promise<{ success: boolean }> {
  const url = new URL(`${graphBaseUrl()}/${encodeURIComponent(params.externalPostId)}`);
  url.searchParams.set('access_token', params.pageAccessToken);
  const { data } = await metaFetch<{ success?: boolean }>(url.toString(), {
    method: 'DELETE',
  });
  return { success: Boolean(data.success ?? true) };
}

export type DirectTokenInspectionResult =
  | {
      kind: 'user';
      fbUserId: string;
      fbUserName: string;
      grantedScopes: string[];
      pages: ManagedFacebookPage[];
    }
  | {
      kind: 'page';
      page: ManagedFacebookPage;
    };

/**
 * Verifies an official Meta Graph API Access Token (either User Access Token or Page Access Token)
 * directly against Meta Graph API without ever accepting Facebook passwords.
 */
export async function inspectDirectFacebookToken(
  accessToken: string
): Promise<DirectTokenInspectionResult> {
  const base = graphBaseUrl();

  // Step 1: Call `/me?fields=id,name` (valid on both User and Page tokens)
  const meUrl = new URL(`${base}/me`);
  meUrl.searchParams.set('fields', 'id,name');
  meUrl.searchParams.set('access_token', accessToken);

  const { data: me } = await metaFetch<{ id: string; name: string }>(meUrl.toString());

  // Step 2: Try `/me/permissions` (only succeeds for User Access Tokens)
  try {
    const permUrl = new URL(`${base}/me/permissions`);
    permUrl.searchParams.set('access_token', accessToken);
    const { data: perms } = await metaFetch<{
      data?: Array<{ permission: string; status: string }>;
    }>(permUrl.toString());

    const grantedScopes = (perms.data ?? [])
      .filter((p) => p.status === 'granted')
      .map((p) => p.permission);

    const pages = await fetchManagedPages(accessToken);
    return {
      kind: 'user',
      fbUserId: me.id,
      fbUserName: me.name,
      grantedScopes,
      pages,
    };
  } catch (err) {
    // Re-throw genuine auth errors (expired/revoked token); otherwise treat as a Page Access Token
    if (err instanceof MetaGraphError && err.code === 190) {
      throw err;
    }

    let category = 'Facebook Page';
    try {
      const pageUrl = new URL(`${base}/${encodeURIComponent(me.id)}`);
      pageUrl.searchParams.set('fields', 'id,name,category');
      pageUrl.searchParams.set('access_token', accessToken);
      const { data: pageInfo } = await metaFetch<{ id: string; name: string; category?: string }>(
        pageUrl.toString()
      );
      if (pageInfo.category) {
        category = pageInfo.category;
      }
    } catch {
      // Keep fallback category label
    }

    return {
      kind: 'page',
      page: {
        id: me.id,
        name: me.name,
        category,
        access_token: accessToken,
      },
    };
  }
}
