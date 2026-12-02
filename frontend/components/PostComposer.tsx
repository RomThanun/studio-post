'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Play,
  Radio,
  RefreshCw,
  Search,
  Send,
  Share2,
  Smile,
  Sparkles,
  Star,
  ThumbsUp,
  Upload,
  X,
} from 'lucide-react';
import type {
  ClientAuthMe,
  ClientMediaItem,
  ClientMetaConnection,
  ClientPage,
  ClientPost,
  PostType,
} from '@/frontend/lib/types';
import {
  defaultNextHourPhnomPenhInput,
  formatPhnomPenhDateTime,
  phnomPenhInputToUtcIso,
} from '@/frontend/lib/timezone';

type ComposerFormat = 'pe' | 'video' | 'photo' | 'text' | 'story' | 'live';
type MediaSourceTab = 'link' | 'upload' | 'recent';

interface AdAccountItem {
  id: string;
  account_id: string;
  name: string;
  currency: string;
  status: string;
}

const COMPOSER_FORMATS: Array<{
  id: ComposerFormat;
  label: string;
  shortLabel: string;
  iconClass: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pe', label: 'Power Editor (PE)', shortLabel: 'Power Editor (PE)', iconClass: 'cp-icon-purple', icon: Layers },
  { id: 'video', label: 'Video', shortLabel: 'Video', iconClass: 'cp-icon-blue', icon: Film },
  { id: 'photo', label: 'Photo', shortLabel: 'Photo', iconClass: 'cp-icon-pink', icon: ImageIcon },
  { id: 'text', label: 'Text', shortLabel: 'Text', iconClass: 'cp-icon-emerald', icon: FileText },
  { id: 'story', label: 'Story', shortLabel: 'Story', iconClass: 'cp-icon-amber', icon: Sparkles },
  { id: 'live', label: 'Live', shortLabel: 'Live', iconClass: 'cp-icon-red', icon: Radio },
];

const EMOJI_LIST = [
  '🔥', '🎉', '☕', '🇰🇭', '❤️', '✨', '🚚', '💬', '📞', '🛒',
  '💸', '👇', '🙏', '👍', '💯', '😍', '🎁', '📣', '⏰', '✅',
  '⭐', '💎', '🛍️', '📍', '🥳', '💥', '⚡', '🌟',
];

function FacebookMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
    </svg>
  );
}

export function PostComposer() {
  const searchParams = useSearchParams();
  const [me, setMe] = useState<ClientAuthMe | null>(null);
  const [metaConnections, setMetaConnections] = useState<ClientMetaConnection[]>([]);
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [mediaItems, setMediaItems] = useState<ClientMediaItem[]>([]);
  const [adAccounts, setAdAccounts] = useState<AdAccountItem[]>([]);

  const [format, setFormat] = useState<ComposerFormat>('text');
  const [caption, setCaption] = useState('');
  const [firstComment, setFirstComment] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Power Editor (PE) Ad Account + Video Source (From Link / Upload / Recent)
  const [adAccountOpen, setAdAccountOpen] = useState(false);
  const [adAccountSearch, setAdAccountSearch] = useState('');
  const [selectedAdAccountId, setSelectedAdAccountId] = useState<string>('');
  const [mediaSourceTab, setMediaSourceTab] = useState<MediaSourceTab>('link');
  const [sourceVideoLink, setSourceVideoLink] = useState('');
  const [fetchedVideoLink, setFetchedVideoLink] = useState<string | null>(null);
  const [recentFilter, setRecentFilter] = useState<'all' | 'image' | 'video'>('all');

  // Format-specific fields
  const [peLinkUrl, setPeLinkUrl] = useState('');
  const [peHeadline, setPeHeadline] = useState('');
  const [peCta, setPeCta] = useState('Like Page / Follow');
  const [liveTitle, setLiveTitle] = useState('');

  // Publishing options
  const [publishMode, setPublishMode] = useState<'now' | 'schedule'>('now');
  const [scheduleInputPP, setScheduleInputPP] = useState<string>(() =>
    defaultNextHourPhnomPenhInput()
  );
  const [delaySeconds, setDelaySeconds] = useState<'5' | '10' | '30'>('5');

  // Page selection, search, sort & favorites
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [selectedMediaId, setSelectedMediaId] = useState<string | null>(null);
  const [pageSearch, setPageSearch] = useState('');
  const [pageSort, setPageSort] = useState<'recent' | 'name' | 'favorites'>('recent');
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [lastPost, setLastPost] = useState<ClientPost | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  const captionRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const t = searchParams.get('type');
    if (t && ['pe', 'video', 'photo', 'text', 'story', 'live'].includes(t)) {
      setFormat(t as ComposerFormat);
    }
    const mId = searchParams.get('mediaId');
    if (mId) {
      setSelectedMediaId(mId);
      setMediaSourceTab('recent');
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    try {
      const [meRes, pagesRes, mediaRes, adRes] = await Promise.all([
        fetch('/api/auth/me'),
        fetch('/api/pages'),
        fetch('/api/media'),
        fetch('/api/ad-accounts'),
      ]);
      if (meRes.ok) setMe((await meRes.json()) as ClientAuthMe);
      if (pagesRes.ok) {
        const pd = await pagesRes.json();
        const loadedPages: ClientPage[] = pd.pages ?? [];
        setPages(loadedPages);
        setMetaConnections(pd.metaConnections ?? []);
        setSelectedPageIds((prev) =>
          prev.length > 0
            ? prev
            : loadedPages.filter((p) => p.status === 'connected').map((p) => p.id)
        );
      }
      if (mediaRes.ok) {
        const md = await mediaRes.json();
        setMediaItems(md.items ?? []);
      }
      if (adRes.ok) {
        const adData = await adRes.json();
        const list: AdAccountItem[] = adData.adAccounts ?? [];
        setAdAccounts(list);
        if (list.length > 0 && !selectedAdAccountId) {
          setSelectedAdAccountId(list[0]!.id);
        }
      }
    } catch {
      setFeedback({ type: 'error', text: 'មិនអាចទាញទិន្នន័យ Page ឬ Media បានទេ។' });
    }
  }, [selectedAdAccountId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const insertEmoji = (emoji: string) => {
    const el = captionRef.current;
    if (!el) {
      setCaption((prev) => prev + emoji);
      return;
    }
    const start = el.selectionStart ?? caption.length;
    const end = el.selectionEnd ?? caption.length;
    const next = caption.slice(0, start) + emoji + caption.slice(end);
    setCaption(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const togglePage = (pageId: string) => {
    setSelectedPageIds((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId]
    );
  };

  const toggleFavorite = (pageId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(pageId) ? prev.filter((id) => id !== pageId) : [...prev, pageId]
    );
  };

  const handleGetVideoFromLink = () => {
    const trimmed = sourceVideoLink.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'សូមបញ្ចូលតំណវីដេអូជាមុនសិន (Facebook, TikTok, YouTube...)' });
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('invalid');
      setFetchedVideoLink(trimmed);
      if (!peLinkUrl) setPeLinkUrl(trimmed);
      setFeedback({
        type: 'success',
        text: 'បានទាញយកតំណវីដេអូរួចរាល់! អ្នកអាចពិនិត្យមើលក្នុង Live Preview ហើយផុសបានភ្លាមៗ។',
      });
    } catch {
      setFeedback({ type: 'error', text: 'តំណ URL មិនត្រឹមត្រូវទេ។ សូមបញ្ចូលតំណ https://...' });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Upload failed');

      const uploaded: ClientMediaItem = data.item;
      setMediaItems((prev) => [uploaded, ...prev]);
      setSelectedMediaId(uploaded.id);
      setFeedback({ type: 'success', text: 'បានផ្ទុកឯកសារជោគជ័យ!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Media upload failed.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async () => {
    setFeedback(null);
    if (selectedPageIds.length === 0) {
      setFeedback({ type: 'error', text: 'សូមជ្រើសរើសយ៉ាងតិច ១ Page ដើម្បីផុស!' });
      return;
    }

    let finalCaption = caption.trim();
    if (format === 'pe') {
      const cardMeta = [peHeadline.trim(), peLinkUrl.trim()].filter(Boolean).join('\n');
      finalCaption = [finalCaption, cardMeta].filter(Boolean).join('\n\n');
    } else if (format === 'live') {
      finalCaption = [liveTitle.trim(), finalCaption].filter(Boolean).join('\n\n');
    }

    const effectiveLink =
      (format === 'pe' ? peLinkUrl.trim() || fetchedVideoLink : fetchedVideoLink) || null;

    if (!finalCaption && !selectedMediaId && !effectiveLink) {
      setFeedback({ type: 'error', text: 'សូមសរសេរខ្លឹមសារ Post ឬបន្ថែមរូប/វីដេអូ!' });
      return;
    }

    let scheduledUtc: string | null = null;
    if (publishMode === 'schedule') {
      try {
        scheduledUtc = phnomPenhInputToUtcIso(scheduleInputPP);
      } catch {
        setFeedback({ type: 'error', text: 'ម៉ោងកំណត់មិនត្រឹមត្រូវ។' });
        return;
      }
    }

    const apiPostType: PostType =
      format === 'pe'
        ? selectedMediaId
          ? mediaItems.find((m) => m.id === selectedMediaId)?.type === 'video'
            ? 'video'
            : 'photo'
          : 'text'
        : format === 'live'
          ? 'video'
          : format;

    setSubmitting(true);
    try {
      let activePost: ClientPost;

      if (publishMode === 'now') {
        const pubRes = await fetch('/api/posts/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postType: apiPostType,
            caption: finalCaption || `[${format.toUpperCase()} Post]`,
            firstComment: firstComment.trim() || null,
            linkUrl: effectiveLink,
            mediaIds: selectedMediaId ? [selectedMediaId] : [],
            targetPageIds: selectedPageIds,
            delaySeconds: Number(delaySeconds),
          }),
        });
        const pubData = await pubRes.json();
        if (!pubRes.ok) throw new Error(pubData.error ?? 'Publish failed');
        activePost = pubData.post;
        const firstErr = pubData.outcomes?.find(
          (o: { status: string; errorMessage?: string }) => o.status === 'failed'
        )?.errorMessage;
        setFeedback({
          type: pubData.failedCount > 0 ? 'error' : 'success',
          text:
            pubData.publishedCount > 0
              ? `បានផុសជោគជ័យ ${pubData.publishedCount} Page (Delay ${delaySeconds}s)${
                  pubData.failedCount > 0 ? ` · បរាជ័យ ${pubData.failedCount} Page` : ''
                }!`
              : firstErr ?? `ការផុសបរាជ័យ (${pubData.failedCount} Page)`,
        });
      } else {
        const createRes = await fetch('/api/posts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postType: apiPostType,
            caption: finalCaption || `[${format.toUpperCase()} Post]`,
            firstComment: firstComment.trim() || null,
            linkUrl: effectiveLink,
            mediaIds: selectedMediaId ? [selectedMediaId] : [],
            targetPageIds: selectedPageIds,
            scheduledAt: scheduledUtc,
          }),
        });
        const createData = await createRes.json();
        if (!createRes.ok) throw new Error(createData.error ?? 'Failed to schedule post');
        activePost = createData.post;
        setFeedback({
          type: 'success',
          text: `បានកំណត់ម៉ោងផុសសម្រាប់ ${formatPhnomPenhDateTime(scheduledUtc)}!`,
        });
      }

      setLastPost(activePost);
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Action failed' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryFailed = async () => {
    if (!lastPost) return;
    setRetrying(true);
    try {
      const res = await fetch(`/api/posts/${lastPost.id}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ retryFailedOnly: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Retry failed');
      setLastPost(data.post);
      setFeedback({
        type: data.failedCount > 0 ? 'error' : 'success',
        text: `Retry បញ្ចប់: ជោគជ័យ ${data.publishedCount} · បរាជ័យ ${data.failedCount}`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Retry failed' });
    } finally {
      setRetrying(false);
    }
  };

  const displayedPages = useMemo(() => {
    const q = pageSearch.trim().toLowerCase();
    const list = pages.filter(
      (p) => !q || p.name.toLowerCase().includes(q) || (p.category ?? '').toLowerCase().includes(q)
    );
    return [...list].sort((a, b) => {
      if (pageSort === 'name') return a.name.localeCompare(b.name);
      if (pageSort === 'favorites') {
        const fa = favoriteIds.includes(a.id) ? 1 : 0;
        const fb = favoriteIds.includes(b.id) ? 1 : 0;
        return fb - fa;
      }
      return b.connected_at.localeCompare(a.connected_at);
    });
  }, [pages, pageSearch, pageSort, favoriteIds]);

  const filteredMedia = useMemo(() => {
    if (recentFilter === 'all') return mediaItems;
    return mediaItems.filter((m) => m.type === recentFilter);
  }, [mediaItems, recentFilter]);

  const filteredAdAccounts = useMemo(() => {
    const q = adAccountSearch.trim().toLowerCase();
    if (!q) return adAccounts;
    return adAccounts.filter(
      (a) => a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)
    );
  }, [adAccounts, adAccountSearch]);

  const activeFormatMeta = COMPOSER_FORMATS.find((f) => f.id === format) ?? COMPOSER_FORMATS[0]!;
  const ActiveFormatIcon = activeFormatMeta.icon;
  const selectedAdAccount = adAccounts.find((a) => a.id === selectedAdAccountId) ?? null;
  const allSelected = pages.length > 0 && selectedPageIds.length === pages.length;
  const previewPage = pages.find((p) => selectedPageIds.includes(p.id)) ?? pages[0];
  const selectedMedia = mediaItems.find((m) => m.id === selectedMediaId) ?? null;
  const primaryFbAccount = metaConnections[0] ?? null;
  const accountName = primaryFbAccount?.fb_user_name || me?.user.name || 'គណនី Facebook';

  return (
    <div className="space-y-5">
      {/* Header Row matching video 00:16 & 01:12 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="cp-heading text-2xl">បង្កើត Post ថ្មី</h1>
          <p className="text-xs text-[var(--cp-text-muted)]">
            គ្រប់ទម្រង់ទាំងអស់ត្រូវបានបើកដំណើរការពេញលេញ — ផុសភ្លាម ឬកំណត់ម៉ោងទៅច្រើន Page
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="cp-surface-subtle inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold text-[var(--cp-text)]">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-md ${activeFormatMeta.iconClass}`}
            >
              <ActiveFormatIcon className="h-3 w-3" />
            </span>
            <span>{activeFormatMeta.shortLabel}</span>
          </span>
          <Link href="/scheduled" className="cp-btn-secondary min-h-[38px] px-3.5 py-1.5 text-xs">
            <CalendarClock className="h-3.5 w-3.5 text-[var(--cp-primary)]" />
            <span>Schedule</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'cp-badge-emerald'
              : feedback.type === 'info'
                ? 'cp-badge-blue'
                : 'cp-badge-rose'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 opacity-75 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="space-y-4 xl:col-span-7">
          {/* 1. ជ្រើសប្រភេទផុស — 6 Compact Square Tiles in 1 Row matching video */}
          <div className="cp-card rounded-2xl p-5">
            <h2 className="cp-heading text-sm">ជ្រើសប្រភេទផុស</h2>
            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {COMPOSER_FORMATS.map((fmt) => {
                const Icon = fmt.icon;
                const active = format === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setFormat(fmt.id)}
                    style={
                      active
                        ? {
                            borderColor: '#7C3AED',
                            backgroundColor: 'var(--cp-primary-soft)',
                          }
                        : {
                            borderColor: 'var(--cp-border)',
                            backgroundColor: 'var(--cp-surface-muted)',
                          }
                    }
                    className="relative flex min-h-[82px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border p-2.5 text-center transition-all hover:border-[var(--cp-primary)]"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${fmt.iconClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="line-clamp-1 text-[11px] font-semibold text-[var(--cp-text)]">
                      {fmt.label}
                    </span>
                    {active && (
                      <span className="cp-icon-purple absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. គណនី Facebook */}
          <div className="cp-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="cp-heading text-sm">គណនី Facebook</h2>
              {metaConnections.length > 0 || pages.some((p) => p.status === 'connected') ? (
                <span className="cp-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Connected
                </span>
              ) : (
                <Link
                  href="/accounts/connect"
                  className="cp-badge-amber inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold hover:underline"
                >
                  ភ្ជាប់ Facebook →
                </Link>
              )}
            </div>
            <div className="mt-3">
              {metaConnections.length > 0 || pages.length > 0 ? (
                <div className="cp-surface-subtle flex items-center justify-between rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="cp-icon-facebook flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                      <FacebookMark className="h-4 w-4" />
                    </span>
                    <div className="leading-tight">
                      <div className="text-xs font-bold text-[var(--cp-text)]">{accountName}</div>
                      <div className="text-[11px] text-[var(--cp-text-muted)]">
                        Facebook Account · {pages.filter((p) => p.status === 'connected').length}{' '}
                        Active Pages
                      </div>
                    </div>
                  </div>
                  <Link
                    href="/accounts"
                    className="text-xs font-semibold text-[var(--cp-primary)] hover:underline"
                  >
                    គ្រប់គ្រង
                  </Link>
                </div>
              ) : (
                <div className="cp-surface-subtle flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-xs text-[var(--cp-text-muted)]">
                  <span>មិនទាន់មានគណនី Facebook ភ្ជាប់នៅឡើយទេ</span>
                  <Link
                    href="/accounts/connect"
                    className="font-semibold text-[var(--cp-primary)] hover:underline"
                  >
                    ភ្ជាប់ឥឡូវនេះ
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* 2B. Facebook Ad Account Selector (shown for Power Editor PE matching video 01:15-01:22) */}
          {format === 'pe' && (
            <div className="cp-card rounded-2xl p-5">
              <h2 className="cp-heading text-sm">Facebook Ad Account</h2>
              <div className="relative mt-3">
                <button
                  type="button"
                  onClick={() => setAdAccountOpen((v) => !v)}
                  className="cp-surface-subtle flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-3 text-left transition hover:border-[var(--cp-primary)]"
                >
                  <div className="flex items-center gap-3">
                    <span className="cp-icon-purple flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
                      <Briefcase className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[var(--cp-text)]">
                        {selectedAdAccount
                          ? selectedAdAccount.name
                          : 'Choose Facebook Ad Account'}
                      </div>
                      <div className="text-[11px] text-[var(--cp-text-muted)]">
                        {selectedAdAccount
                          ? `${selectedAdAccount.id} · ${selectedAdAccount.status} · ${selectedAdAccount.currency}`
                          : adAccounts.length > 0
                            ? `${adAccounts.length} Ad Accounts available`
                            : 'Select Ad Account (optional for organic PE posts)'}
                      </div>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-[var(--cp-text-muted)] transition-transform ${
                      adAccountOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {adAccountOpen && (
                  <div className="cp-card cp-animate-in mt-2 rounded-xl p-3 shadow-xl">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                      <input
                        value={adAccountSearch}
                        onChange={(e) => setAdAccountSearch(e.target.value)}
                        placeholder="Search Ad Accounts..."
                        className="cp-input h-9 pl-9 text-xs"
                      />
                    </div>
                    <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
                      {filteredAdAccounts.length === 0 ? (
                        <div className="cp-surface-subtle rounded-lg p-3 text-center text-xs text-[var(--cp-text-muted)]">
                          មិនទាន់មាន Facebook Ad Account ភ្ជាប់ទេ — អ្នកនៅតែអាចផុស Power Editor (PE)
                          បានធម្មតា។
                        </div>
                      ) : (
                        filteredAdAccounts.map((acct) => (
                          <button
                            key={acct.id}
                            type="button"
                            onClick={() => {
                              setSelectedAdAccountId(acct.id);
                              setAdAccountOpen(false);
                            }}
                            className="cp-surface-subtle flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition hover:border-[var(--cp-primary)]"
                          >
                            <div>
                              <div className="font-semibold text-[var(--cp-text)]">{acct.name}</div>
                              <div className="text-[11px] text-[var(--cp-text-muted)]">
                                {acct.id} · {acct.status} · {acct.currency}
                              </div>
                            </div>
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 3. Media / Video Source Card (From Link / Upload / Recent matching video 01:15-01:20) */}
          {(format === 'pe' || format === 'video' || format === 'photo' || format === 'story') && (
            <div className="cp-card rounded-2xl p-5">
              <h2 className="cp-heading text-sm">
                {format === 'photo' ? 'រូបភាព · Media Source' : 'ប្រភពវីដេអូ · Media Source'}
              </h2>

              {/* 3 Source Tabs */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'link', label: 'From Link', icon: Link2 },
                    { id: 'upload', label: 'Upload', icon: Upload },
                    { id: 'recent', label: 'Recent', icon: Clock },
                  ] as const
                ).map((tabItem) => {
                  const Icon = tabItem.icon;
                  const active = mediaSourceTab === tabItem.id;
                  return (
                    <button
                      key={tabItem.id}
                      type="button"
                      onClick={() => setMediaSourceTab(tabItem.id)}
                      style={
                        active
                          ? {
                              borderColor: '#7C3AED',
                              backgroundColor: 'var(--cp-primary-soft)',
                              color: 'var(--cp-text)',
                            }
                          : {
                              borderColor: 'var(--cp-border)',
                              backgroundColor: 'var(--cp-surface-muted)',
                              color: 'var(--cp-text-secondary)',
                            }
                      }
                      className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition"
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tabItem.label}</span>
                    </button>
                  );
                })}
              </div>

              {mediaSourceTab === 'link' && (
                <div className="mt-3.5 space-y-2">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                      <input
                        value={sourceVideoLink}
                        onChange={(e) => setSourceVideoLink(e.target.value)}
                        placeholder="Paste your video or media link here..."
                        className="cp-input h-10 pl-9 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleGetVideoFromLink}
                      className="cp-btn-primary h-10 shrink-0 px-4 text-xs"
                    >
                      Get Video
                    </button>
                  </div>
                  <p className="text-[11px] text-[var(--cp-text-muted)]">
                    Facebook · TikTok · YouTube · Instagram · X · Public links
                  </p>
                </div>
              )}

              {mediaSourceTab === 'upload' && (
                <div className="cp-surface-subtle mt-3.5 flex flex-col items-center justify-center rounded-xl border-dashed p-6 text-center">
                  <Upload className="h-7 w-7 text-[var(--cp-primary)]" />
                  <div className="mt-2 text-xs font-semibold text-[var(--cp-text)]">
                    អូសទម្លាក់ ឬចុចជ្រើសឯកសារ (JPG, PNG, WEBP, MP4, MOV)
                  </div>
                  <div className="mt-0.5 text-[11px] text-[var(--cp-text-muted)]">
                    រូបភាពដល់ 10 MB · វីដេអូដល់ 100 MB (រក្សាទុកក្នុង Supabase Storage)
                  </div>
                  <label className="cp-btn-primary mt-3 min-h-[40px] cursor-pointer px-4 py-2 text-xs">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{uploading ? 'កំពុងផ្ទុក...' : 'ជ្រើសឯកសារ'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                      className="hidden"
                      onChange={handleFileUpload}
                      disabled={uploading}
                    />
                  </label>
                </div>
              )}

              {mediaSourceTab === 'recent' && (
                <div className="mt-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--cp-text-secondary)]">
                      Recent ({filteredMedia.length})
                    </span>
                    <select
                      value={recentFilter}
                      onChange={(e) =>
                        setRecentFilter(e.target.value as 'all' | 'image' | 'video')
                      }
                      className="cp-input h-8 w-32 py-1 text-[11px]"
                    >
                      <option value="all">All Time</option>
                      <option value="image">Images Only</option>
                      <option value="video">Videos Only</option>
                    </select>
                  </div>
                  {filteredMedia.length === 0 ? (
                    <div className="cp-surface-subtle rounded-xl border-dashed p-6 text-center text-xs text-[var(--cp-text-muted)]">
                      មិនទាន់មានឯកសារ Media នៅឡើយទេ។ សូមប្រើផ្ទាំង Upload ដើម្បីផ្ទុកឯកសារដំបូង។
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                      {filteredMedia.slice(0, 10).map((item) => {
                        const selected = selectedMediaId === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedMediaId(selected ? null : item.id)}
                            style={{
                              borderColor: selected ? '#7C3AED' : 'var(--cp-border)',
                            }}
                            className="relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2"
                          >
                            {item.type === 'image' ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={item.url}
                                alt={item.filename ?? 'Media'}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full flex-col items-center justify-center bg-slate-900 text-[10px] font-bold text-white">
                                <Play className="h-4 w-4 text-indigo-400" />
                                <span className="mt-0.5">VIDEO</span>
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {format === 'pe' && (
                <div className="mt-4 grid grid-cols-1 gap-3 border-t pt-4 sm:grid-cols-3" style={{ borderColor: 'var(--cp-border)' }}>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      តំណភ្ជាប់ · Destination URL
                    </label>
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                      <input
                        value={peLinkUrl}
                        onChange={(e) => setPeLinkUrl(e.target.value)}
                        className="cp-input h-10 pl-9 text-xs"
                        placeholder="https://your-shop.com/promo"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      ប៊ូតុង CTA
                    </label>
                    <select
                      value={peCta}
                      onChange={(e) => setPeCta(e.target.value)}
                      className="cp-input h-10 text-xs"
                    >
                      <option value="Like Page / Follow">Like Page / Follow</option>
                      <option value="Learn More">Learn More</option>
                      <option value="Shop Now">Shop Now</option>
                      <option value="Send Message">Send Message</option>
                      <option value="Order Now">Order Now</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      ចំណងជើង Card · Headline
                    </label>
                    <input
                      value={peHeadline}
                      onChange={(e) => setPeHeadline(e.target.value)}
                      className="cp-input h-10 text-xs"
                      placeholder="បញ្ចុះតម្លៃ 50% ចុងសប្តាហ៍នេះ!"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {format === 'live' && (
            <div className="cp-card space-y-2.5 rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="cp-heading text-sm">ការកំណត់ផ្សាយផ្ទាល់ (Live Stream)</span>
                <Link
                  href="/tools/live"
                  className="text-xs font-semibold text-[var(--cp-primary)] hover:underline"
                >
                  បើក RTMP Stream Key ពេញ →
                </Link>
              </div>
              <input
                value={liveTitle}
                onChange={(e) => setLiveTitle(e.target.value)}
                className="cp-input text-xs"
                placeholder="ចំណងជើងផ្សាយផ្ទាល់..."
              />
            </div>
          )}

          {/* 4. សរសេរ Post + Working Emoji Picker + First Comment */}
          <div className="cp-card rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="cp-heading text-sm">សរសេរ Post</h2>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  className="cp-header-control h-8 px-3 text-xs"
                >
                  <Smile className="h-3.5 w-3.5 text-amber-400" />
                  <span>ចុច 😀 ដើម្បីជ្រើស Emoji</span>
                </button>
                {showEmojiPicker && (
                  <div className="cp-card cp-animate-in absolute right-0 z-20 mt-2 grid w-64 grid-cols-7 gap-1 rounded-2xl p-2.5 shadow-2xl">
                    {EMOJI_LIST.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          insertEmoji(em);
                          setShowEmojiPicker(false);
                        }}
                        className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-base transition hover:bg-[var(--cp-control-hover)]"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <textarea
              ref={captionRef}
              rows={4}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="សរសេរ Post របស់អ្នកនៅទីនេះ..."
              className="cp-input mt-3"
            />
            <div className="mt-1 flex justify-end text-[11px] text-[var(--cp-text-muted)]">
              {caption.length} តួអក្សរ
            </div>

            <div className="mt-3">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--cp-text-secondary)]">
                <MessageCircle className="h-3.5 w-3.5 text-[var(--cp-primary)]" />
                First Comment (ជាជម្រើស · Optional)
              </label>
              <input
                value={firstComment}
                onChange={(e) => setFirstComment(e.target.value)}
                placeholder='ឧ. សួរតម្លៃសូមខំមិន "price" ឬ "តម្លៃ" ខាងក្រោម 👇'
                className="cp-input"
              />
            </div>
          </div>

          {/* 5. Publishing Options */}
          <div className="cp-card rounded-2xl p-5">
            <h2 className="cp-heading text-sm">Publishing Options · របៀបផុស</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select
                value={publishMode}
                onChange={(e) => setPublishMode(e.target.value as 'now' | 'schedule')}
                className="cp-input"
              >
                <option value="now">ផុសឥឡូវ (Publish Now)</option>
                <option value="schedule">កំណត់ពេលផុស (Schedule)</option>
              </select>

              {publishMode === 'schedule' ? (
                <input
                  type="datetime-local"
                  value={scheduleInputPP}
                  onChange={(e) => setScheduleInputPP(e.target.value)}
                  className="cp-input"
                />
              ) : (
                <div className="cp-surface-subtle flex items-center rounded-xl px-3.5 text-xs text-[var(--cp-text-muted)]">
                  ផុសភ្លាមៗទៅកាន់គ្រប់ Page ដែលបានជ្រើស
                </div>
              )}
            </div>
          </div>

          {/* 6. Select Pages + Bottom Action Bar */}
          <div className="cp-card rounded-2xl p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="cp-heading text-sm">Select Pages · ជ្រើសរើស Page</h2>
              <div className="flex flex-1 gap-2 sm:max-w-md">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--cp-text-muted)]" />
                  <input
                    value={pageSearch}
                    onChange={(e) => setPageSearch(e.target.value)}
                    placeholder="ស្វែងរក Page..."
                    className="cp-input h-9 py-1.5 pl-9 text-xs"
                  />
                </div>
                <select
                  value={pageSort}
                  onChange={(e) => setPageSort(e.target.value as 'recent' | 'name' | 'favorites')}
                  className="cp-input h-9 w-36 py-1.5 text-xs"
                >
                  <option value="recent">Recently Connected</option>
                  <option value="name">Name A–Z</option>
                  <option value="favorites">Favorites</option>
                </select>
              </div>
            </div>

            <div className="mt-4 max-h-64 space-y-2 overflow-y-auto pr-1">
              {pages.length === 0 ? (
                <div className="cp-surface-subtle rounded-xl border-dashed p-6 text-center">
                  <p className="text-xs font-medium text-[var(--cp-text-secondary)]">
                    មិនទាន់មាន Facebook Page សម្រាប់ជ្រើសរើសទេ
                  </p>
                  <Link
                    href="/accounts/connect"
                    className="cp-btn-facebook mt-3 min-h-[38px] px-4 py-1.5 text-xs"
                  >
                    ភ្ជាប់គណនី Facebook ឥឡូវនេះ
                  </Link>
                </div>
              ) : (
                displayedPages.map((pg) => {
                  const checked = selectedPageIds.includes(pg.id);
                  const isFav = favoriteIds.includes(pg.id);
                  return (
                    <div
                      key={pg.id}
                      onClick={() => togglePage(pg.id)}
                      style={
                        checked
                          ? {
                              borderColor: '#7C3AED',
                              backgroundColor: 'var(--cp-primary-soft)',
                            }
                          : {
                              borderColor: 'var(--cp-border)',
                              backgroundColor: 'var(--cp-surface-muted)',
                            }
                      }
                      className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2 transition"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePage(pg.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="h-4 w-4 shrink-0 rounded accent-indigo-500"
                        />
                        <span className="cp-icon-facebook flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                          {pg.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[var(--cp-text)]">
                            {pg.name}
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[var(--cp-text-muted)]">
                            <span className="truncate">{pg.category ?? 'Facebook Page'}</span>
                            <span>·</span>
                            <span
                              className={
                                pg.status === 'connected'
                                  ? 'text-[var(--cp-emerald-text)]'
                                  : 'text-[var(--cp-rose-text)]'
                              }
                            >
                              {pg.status === 'connected' ? 'Connected' : 'Expired'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(pg.id);
                        }}
                        className="rounded-lg p-1.5 transition hover:bg-[var(--cp-control-hover)]"
                        aria-label="Toggle favorite page"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            isFav ? 'fill-amber-400 text-amber-400' : 'text-[var(--cp-text-muted)]'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div
              className="mt-4 flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between"
              style={{ borderTop: '1px solid var(--cp-border)' }}
            >
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--cp-text)]">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelectedPageIds(e.target.checked ? pages.map((p) => p.id) : [])
                    }
                    className="h-4 w-4 rounded accent-indigo-500"
                  />
                  <span>ជ្រើសទាំងអស់</span>
                </label>
                <span className="cp-badge-indigo rounded-full px-2.5 py-0.5 text-xs font-semibold">
                  {selectedPageIds.length} បានជ្រើស
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Anti-spam delay between pages"
                  value={delaySeconds}
                  onChange={(e) => setDelaySeconds(e.target.value as '5' | '10' | '30')}
                  className="cp-input h-11 w-28 py-1.5 text-xs font-semibold"
                >
                  <option value="5">Delay 5s</option>
                  <option value="10">Delay 10s</option>
                  <option value="30">Delay 30s</option>
                </select>

                <button
                  type="button"
                  disabled={submitting || selectedPageIds.length === 0}
                  onClick={handleSubmit}
                  className="cp-btn-primary min-h-[44px] flex-1 px-6 py-2.5 text-sm sm:flex-initial"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : publishMode === 'schedule' ? (
                    <CalendarClock className="h-4 w-4" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>{publishMode === 'schedule' ? 'កំណត់ម៉ោង' : 'ផុសឥឡូវ'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT STICKY COLUMN: Live Preview (including 2-Card PE Preview matching video 01:15-01:25) */}
        <div className="space-y-5 xl:sticky xl:top-20 xl:col-span-5">
          <div className="cp-card rounded-2xl p-5">
            <div className="mb-3.5 flex items-center justify-between">
              <h2 className="cp-heading text-sm">
                {format === 'pe' ? 'PE Preview' : 'Post Preview'}
              </h2>
              <span className="cp-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                Live preview
              </span>
            </div>

            {format === 'story' ? (
              <div className="mx-auto flex aspect-[9/16] max-w-[260px] flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-slate-900 p-4 text-white shadow-lg">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-xs font-bold">
                    {previewPage?.name.slice(0, 1) ?? 'P'}
                  </div>
                  <div className="text-xs font-semibold">
                    {previewPage?.name ?? 'Facebook Page របស់អ្នក'}
                  </div>
                </div>
                {selectedMedia?.type === 'image' && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedMedia.url}
                    alt="Story"
                    className="my-2 max-h-60 w-full rounded-xl object-cover"
                  />
                )}
                <p className="whitespace-pre-wrap text-center text-sm font-medium">
                  {caption || 'ខ្លឹមសារ Story របស់អ្នក...'}
                </p>
              </div>
            ) : (
              <div
                className="overflow-hidden rounded-xl"
                style={{
                  backgroundColor: 'var(--cp-surface-muted)',
                  border: '1px solid var(--cp-border)',
                }}
              >
                <div className="flex items-center justify-between p-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="cp-icon-facebook flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold">
                      {previewPage?.name.slice(0, 1) ?? 'P'}
                    </span>
                    <div>
                      <div className="text-xs font-semibold text-[var(--cp-text)]">
                        {previewPage?.name ?? 'Facebook Page របស់អ្នក'}
                      </div>
                      <div className="flex items-center gap-1 text-[10.5px] text-[var(--cp-text-muted)]">
                        <span>អម្បាញ់មិញ</span> · <Globe className="h-3 w-3" />
                      </div>
                    </div>
                  </div>
                  <MoreHorizontal className="h-4 w-4 text-[var(--cp-text-muted)]" />
                </div>

                <div className="whitespace-pre-wrap px-3.5 pb-3 text-xs leading-relaxed text-[var(--cp-text)]">
                  {format === 'live' && liveTitle && (
                    <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      <Radio className="h-3 w-3" /> LIVE · {liveTitle}
                    </div>
                  )}
                  <div>
                    {caption || (
                      <span className="text-[var(--cp-text-muted)]">
                        Caption របស់អ្នកនឹងបង្ហាញនៅទីនេះ...
                      </span>
                    )}
                  </div>
                </div>

                {/* Power Editor 2-Card Split Preview matching video 01:15-01:25 */}
                {format === 'pe' ? (
                  <>
                    <div className="grid grid-cols-2 gap-2 px-3 pb-3">
                      <div
                        className="flex aspect-square flex-col items-center justify-center overflow-hidden rounded-xl p-3 text-center"
                        style={{
                          backgroundColor: 'var(--cp-surface-subtle)',
                          border: '1px solid var(--cp-border)',
                        }}
                      >
                        {selectedMedia?.type === 'image' ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={selectedMedia.url}
                            alt="PE Video/Image"
                            className="h-full w-full rounded-lg object-cover"
                          />
                        ) : (
                          <>
                            <span className="cp-icon-purple flex h-9 w-9 items-center justify-center rounded-xl">
                              <Play className="h-4 w-4" />
                            </span>
                            <div className="mt-2 text-xs font-semibold text-[var(--cp-text)]">
                              Preview
                            </div>
                            <div className="mt-0.5 line-clamp-1 text-[10px] text-[var(--cp-text-muted)]">
                              {fetchedVideoLink
                                ? fetchedVideoLink.replace(/^https?:\/\//, '')
                                : selectedMedia?.filename ?? 'ជ្រើសវីដេអូ ឬរូបភាព'}
                            </div>
                          </>
                        )}
                      </div>

                      <div
                        className="flex aspect-square flex-col items-center justify-center rounded-xl p-3 text-center"
                        style={{
                          backgroundColor: 'var(--cp-surface-subtle)',
                          border: '1px solid var(--cp-border)',
                        }}
                      >
                        <span className="cp-icon-pink flex h-9 w-9 items-center justify-center rounded-xl">
                          <ImageIcon className="h-4 w-4" />
                        </span>
                        <div className="mt-2 text-xs font-semibold text-[var(--cp-text)]">
                          រូបភាព / Logo
                        </div>
                        <div className="mt-0.5 text-[10px] text-[var(--cp-text-muted)]">
                          {peHeadline || 'Logo Video របស់អ្នក'}
                        </div>
                      </div>
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5"
                      style={{
                        backgroundColor: 'var(--cp-surface)',
                        borderTop: '1px solid var(--cp-border)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[10px] text-[var(--cp-text-muted)]">
                          Facebook
                        </div>
                        <div className="truncate text-xs font-bold text-[var(--cp-text)]">
                          {previewPage?.name ?? 'Facebook Page'}
                        </div>
                      </div>
                      <span className="cp-btn-secondary shrink-0 px-3 py-1 text-[11px]">
                        {peCta}
                      </span>
                    </div>
                  </>
                ) : (
                  selectedMedia && (
                    <div className="bg-black">
                      {selectedMedia.type === 'image' ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={selectedMedia.url}
                          alt="Media preview"
                          className="max-h-64 w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-44 items-center justify-center text-xs font-semibold text-white">
                          Video: {selectedMedia.filename}
                        </div>
                      )}
                    </div>
                  )
                )}

                <div
                  className="grid grid-cols-3 px-2 py-1 text-xs font-semibold text-[var(--cp-text-secondary)]"
                  style={{ borderTop: '1px solid var(--cp-border)' }}
                >
                  <div className="flex items-center justify-center gap-1.5 py-2">
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span>ចូលចិត្ត</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 py-2">
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>បញ្ចេញមតិ</span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 py-2">
                    <Share2 className="h-3.5 w-3.5" />
                    <span>ចែករំលែក</span>
                  </div>
                </div>

                {firstComment.trim() && (
                  <div
                    className="px-3.5 py-2.5 text-xs"
                    style={{ borderTop: '1px solid var(--cp-border)' }}
                  >
                    <span className="font-semibold text-[var(--cp-text)]">
                      {previewPage?.name ?? 'Page'}:{' '}
                    </span>
                    <span className="text-[var(--cp-text-secondary)]">{firstComment}</span>
                  </div>
                )}
              </div>
            )}

            <div
              className="mt-4 flex items-center justify-between pt-3 text-xs"
              style={{ borderTop: '1px solid var(--cp-border)' }}
            >
              <span className="text-[var(--cp-text-secondary)]">
                Page ដែលបានជ្រើស:{' '}
                <strong className="text-[var(--cp-text)]">{selectedPageIds.length}</strong>
              </span>
              <span className="text-[var(--cp-text-secondary)]">
                របៀបផុស:{' '}
                <strong className="text-[var(--cp-primary-soft-text)]">
                  {publishMode === 'schedule' ? 'កំណត់ពេលផុស' : 'ផុសឥឡូវ'}
                </strong>
              </span>
            </div>
          </div>

          {/* Delivery Status Results */}
          {lastPost && (
            <div className="cp-card cp-animate-in rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="cp-heading text-sm">លទ្ធផលការផុស</h3>
                {lastPost.targets.some((t) => t.publish_status === 'failed') && (
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={handleRetryFailed}
                    className="cp-btn-soft-amber px-3 py-1.5 text-xs"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${retrying ? 'animate-spin' : ''}`} />
                    Retry Failed
                  </button>
                )}
              </div>
              <div className="mt-3 space-y-2">
                {lastPost.targets.map((target) => (
                  <div
                    key={target.id}
                    className="cp-surface-subtle flex items-start justify-between gap-3 rounded-xl p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--cp-text)]">
                        {target.page_name ?? target.page_id}
                      </div>
                      {target.error_message && (
                        <div className="mt-0.5 text-[var(--cp-rose-text)]">
                          {target.error_message}
                        </div>
                      )}
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold ${
                        target.publish_status === 'published'
                          ? 'cp-badge-emerald'
                          : target.publish_status === 'failed'
                            ? 'cp-badge-rose'
                            : 'cp-badge-blue'
                      }`}
                    >
                      {target.publish_status === 'published' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : target.publish_status === 'failed' ? (
                        <AlertCircle className="h-3 w-3" />
                      ) : null}
                      {target.publish_status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
