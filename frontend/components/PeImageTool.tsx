'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  Globe,
  Layers,
  Link2,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  ThumbsUp,
  Upload,
  X,
} from 'lucide-react';
import type { ClientMediaItem, ClientPage } from '@/frontend/lib/types';
import { defaultNextHourPhnomPenhInput, phnomPenhInputToUtcIso } from '@/frontend/lib/timezone';

export function PeImageTool() {
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [uploadedMedia, setUploadedMedia] = useState<ClientMediaItem | null>(null);
  const [caption, setCaption] = useState('ប្រូម៉ូសិនពិសេសថ្ងៃនេះ! ចុចលើរូបភាពដើម្បីមើលព័ត៌មានលម្អិត 👇');
  const [headline, setHeadline] = useState('បញ្ចុះតម្លៃ 30% សម្រាប់ការបញ្ជាទិញថ្ងៃនេះ');
  const [description, setDescription] = useState('ដឹកជញ្ជូនរហ័សទូទាំង ២៥ ខេត្ត-ក្រុង 🇰🇭');
  const [linkUrl, setLinkUrl] = useState('https://studiopost.app/promo');
  const [ctaLabel, setCtaLabel] = useState('Shop Now');
  const [publishMode, setPublishMode] = useState<'now' | 'schedule'>('now');
  const [schedulePP, setSchedulePP] = useState(() => defaultNextHourPhnomPenhInput());
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetch('/api/pages')
      .then((r) => (r.ok ? r.json() : { pages: [] }))
      .then((d) => {
        const list: ClientPage[] = d.pages ?? [];
        setPages(list);
        setSelectedPageIds(list.filter((p) => p.status === 'connected').map((p) => p.id));
      })
      .catch(() => undefined);
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Upload failed');
      setUploadedMedia(data.item);
      setNotice({ type: 'success', text: 'បានផ្ទុករូបភាព PE រួចរាល់!' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed' });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handlePublish = async () => {
    if (selectedPageIds.length === 0) {
      setNotice({ type: 'error', text: 'សូមជ្រើសរើសយ៉ាងតិច ១ Page!' });
      return;
    }
    setSubmitting(true);
    setNotice(null);
    try {
      const fullCaption = [caption.trim(), headline.trim(), description.trim()]
        .filter(Boolean)
        .join('\n');
      const normalizedLink = linkUrl.trim() || null;
      const scheduledAt = publishMode === 'schedule' ? phnomPenhInputToUtcIso(schedulePP) : null;

      if (publishMode === 'now') {
        const pubRes = await fetch('/api/posts/publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postType: uploadedMedia ? 'photo' : 'text',
            caption: fullCaption,
            linkUrl: normalizedLink,
            mediaIds: uploadedMedia ? [uploadedMedia.id] : [],
            targetPageIds: selectedPageIds,
            delaySeconds: 5,
          }),
        });
        const pub = await pubRes.json();
        if (!pubRes.ok) throw new Error(pub.error ?? 'Publish failed');
        const firstErr = pub.outcomes?.find((o: { status: string; errorMessage?: string }) => o.status === 'failed')?.errorMessage;
        setNotice({
          type: pub.failedCount > 0 ? 'error' : 'success',
          text:
            pub.publishedCount > 0
              ? `បានផុស PE Image ជោគជ័យ ${pub.publishedCount} Page!`
              : firstErr ?? `ការផុស PE Image បរាជ័យ (${pub.failedCount} Page)`,
        });
      } else {
        const createRes = await fetch('/api/posts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            postType: uploadedMedia ? 'photo' : 'text',
            caption: fullCaption,
            linkUrl: normalizedLink,
            mediaIds: uploadedMedia ? [uploadedMedia.id] : [],
            targetPageIds: selectedPageIds,
            scheduledAt,
          }),
        });
        const created = await createRes.json();
        if (!createRes.ok) throw new Error(created.error ?? 'Failed to schedule PE post');
        setNotice({ type: 'success', text: 'បានកំណត់ម៉ោងផុស PE Image រួចរាល់!' });
      }
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Error' });
    } finally {
      setSubmitting(false);
    }
  };

  const previewPage = pages.find((p) => selectedPageIds.includes(p.id)) ?? pages[0];

  return (
    <div className="space-y-6">
      <div className="cp-card flex items-center gap-3.5 rounded-2xl p-6">
        <span className="cp-icon-purple flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
          <Layers className="h-6 w-6" />
        </span>
        <div>
          <h1 className="cp-heading text-2xl">រូប PE · Power Editor Image Post</h1>
          <p className="text-sm text-[var(--cp-text-secondary)]">
            បង្កើតរូបភាព Card ភ្ជាប់ Link &amp; ប៊ូតុង CTA ដ៏ទាក់ទាញ ហើយផុសទៅច្រើន Facebook Page
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
          }`}
        >
          <span>{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="cp-card space-y-4 rounded-2xl p-6 lg:col-span-7">
          <div className="cp-surface-subtle flex flex-col gap-3 rounded-xl border-dashed p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-xs font-semibold text-[var(--cp-text)]">
                1. រូបភាព Card (JPG, PNG, WEBP)
              </div>
              <div className="text-[11px] text-[var(--cp-text-muted)]">
                ទំហំណែនាំ 1200×630 ឬ 1080×1080
              </div>
            </div>
            <label className="cp-btn-primary min-h-[42px] cursor-pointer px-4 py-2 text-xs">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              <span>{uploading ? 'កំពុងផ្ទុក...' : 'ផ្ទុករូបភាព'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleUpload}
                disabled={uploading}
              />
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              2. Caption Post
            </label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="cp-input"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                3. ចំណងជើង Headline
              </label>
              <input
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="cp-input"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                ប៊ូតុង Call-to-Action
              </label>
              <select
                value={ctaLabel}
                onChange={(e) => setCtaLabel(e.target.value)}
                className="cp-input"
              >
                <option value="Shop Now">Shop Now</option>
                <option value="Learn More">Learn More</option>
                <option value="Send Message">Send Message</option>
                <option value="Order Now">Order Now</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              4. តំណភ្ជាប់ · Destination URL
            </label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--cp-text-muted)]" />
              <input
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                className="cp-input pl-9"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              ការពិពណ៌នាខ្លី · Short Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="cp-input"
            />
          </div>

          <div>
            <div className="mb-2 text-xs font-semibold text-[var(--cp-text-secondary)]">
              5. ជ្រើសរើស Page ({selectedPageIds.length} បានជ្រើស)
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {pages.length === 0 ? (
                <div className="cp-surface-subtle col-span-full rounded-xl border-dashed p-4 text-center text-xs text-[var(--cp-text-muted)]">
                  មិនទាន់មាន Page ភ្ជាប់ទេ —{' '}
                  <Link href="/accounts/connect" className="font-semibold text-[var(--cp-primary)] hover:underline">
                    ភ្ជាប់គណនី Facebook ឥឡូវនេះ
                  </Link>
                </div>
              ) : (
                pages.map((pg) => {
                  const checked = selectedPageIds.includes(pg.id);
                  return (
                    <label
                      key={pg.id}
                      className="cp-surface-subtle flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedPageIds((prev) =>
                            prev.includes(pg.id)
                              ? prev.filter((id) => id !== pg.id)
                              : [...prev, pg.id]
                          )
                        }
                        className="h-4 w-4 accent-indigo-500"
                      />
                      <span className="truncate text-[var(--cp-text)]">{pg.name}</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
            <select
              value={publishMode}
              onChange={(e) => setPublishMode(e.target.value as 'now' | 'schedule')}
              className="cp-input"
            >
              <option value="now">ផុសឥឡូវ (Publish Now)</option>
              <option value="schedule">កំណត់ម៉ោងផុស (Schedule)</option>
            </select>
            {publishMode === 'schedule' ? (
              <input
                type="datetime-local"
                value={schedulePP}
                onChange={(e) => setSchedulePP(e.target.value)}
                className="cp-input"
              />
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handlePublish}
                className="cp-btn-primary min-h-[44px] cursor-pointer px-5 py-2.5 text-sm"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>ផុសឥឡូវ</span>
              </button>
            )}
          </div>

          {publishMode === 'schedule' && (
            <button
              type="button"
              disabled={submitting}
              onClick={handlePublish}
              className="cp-btn-primary min-h-[44px] w-full cursor-pointer px-5 py-2.5 text-sm"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CalendarClock className="h-4 w-4" />
              )}
              <span>កំណត់ម៉ោងផុស PE Image</span>
            </button>
          )}
        </div>

        {/* Live PE Card Preview */}
        <div className="cp-card rounded-2xl p-5 lg:sticky lg:top-20 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="cp-heading text-sm">PE Card Preview</h2>
            <span className="cp-badge-emerald rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              Live
            </span>
          </div>

          <div className="cp-surface-subtle overflow-hidden rounded-xl">
            <div className="flex items-center gap-2.5 p-3.5">
              <span className="cp-icon-facebook flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold">
                {previewPage?.name.slice(0, 1) ?? 'P'}
              </span>
              <div>
                <div className="text-xs font-semibold text-[var(--cp-text)]">
                  {previewPage?.name ?? 'Facebook Page'}
                </div>
                <div className="flex items-center gap-1 text-[10.5px] text-[var(--cp-text-muted)]">
                  <span>អម្បាញ់មិញ</span> · <Globe className="h-3 w-3" />
                </div>
              </div>
            </div>
            <div className="whitespace-pre-wrap px-3.5 pb-3 text-xs text-[var(--cp-text)]">
              {caption}
            </div>
            <div className="flex h-48 items-center justify-center bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 text-white">
              {uploadedMedia?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={uploadedMedia.url}
                  alt="PE Banner"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="text-center">
                  <Layers className="mx-auto h-8 w-8 opacity-90" />
                  <div className="mt-1 text-xs font-semibold">PE Banner Preview</div>
                </div>
              )}
            </div>
            <div
              className="flex items-center justify-between gap-3 p-3.5"
              style={{
                backgroundColor: 'var(--cp-surface)',
                borderTop: '1px solid var(--cp-border)',
              }}
            >
              <div className="min-w-0">
                <div className="truncate text-[10px] uppercase text-[var(--cp-text-muted)]">
                  {linkUrl.replace(/^https?:\/\//, '')}
                </div>
                <div className="truncate text-xs font-bold text-[var(--cp-text)]">{headline}</div>
                <div className="truncate text-[11px] text-[var(--cp-text-secondary)]">
                  {description}
                </div>
              </div>
              <span className="cp-btn-secondary shrink-0 px-3 py-1.5 text-[11px]">{ctaLabel}</span>
            </div>
            <div
              className="grid grid-cols-3 py-2 text-center text-[11px] font-semibold text-[var(--cp-text-secondary)]"
              style={{ borderTop: '1px solid var(--cp-border)' }}
            >
              <span className="inline-flex items-center justify-center gap-1">
                <ThumbsUp className="h-3.5 w-3.5" /> ចូលចិត្ត
              </span>
              <span className="inline-flex items-center justify-center gap-1">
                <MessageCircle className="h-3.5 w-3.5" /> បញ្ចេញមតិ
              </span>
              <span className="inline-flex items-center justify-center gap-1">
                <Share2 className="h-3.5 w-3.5" /> ចែករំលែក
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
