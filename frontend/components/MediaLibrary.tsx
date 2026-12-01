'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Film, Image as ImageIcon, Loader2, ShieldCheck, Upload, X } from 'lucide-react';
import type { ClientMediaItem } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

function formatBytes(bytes: number | null): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MediaLibrary() {
  const [items, setItems] = useState<ClientMediaItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadMedia = useCallback(async () => {
    try {
      const res = await fetch('/api/media');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to load media');
      setItems(data.items ?? []);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load media library.',
      });
    }
  }, []);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const handleUpload = async (file: File) => {
    setUploading(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Upload rejected.');
      setFeedback({
        type: 'success',
        text: 'បានផ្ទុកឯកសារដោយជោគជ័យ · Media uploaded and ready for posting!',
      });
      await loadMedia();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Upload failed.',
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cp-card rounded-2xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <h1 className="cp-heading text-2xl">
              Media Library · បណ្ណាល័យរូបភាព និងវីដេអូ
            </h1>
            <p className="text-sm text-[var(--cp-text-secondary)]">
              ផ្ទុក និងរក្សាទុករូបភាព ឬវីដេអូរបស់អ្នក ដើម្បីប្រើក្នុង Post និង Story ភ្លាមៗ · Store
              photos and videos for your Facebook Posts.
            </p>
            <div className="flex flex-wrap gap-2 pt-0.5">
              <span className="cp-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                សុវត្ថិភាពខ្ពស់ · Secure Storage
              </span>
              <span className="cp-badge-neutral inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium">
                JPG, PNG, WEBP (10 MB) · MP4, MOV (100 MB)
              </span>
            </div>
          </div>

          <label className="cp-btn-primary min-h-[44px] cursor-pointer self-start px-5 py-2.5 text-sm sm:self-center">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            {uploading ? 'Uploading…' : 'Upload Media · ផ្ទុកឯកសារ'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleUpload(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {feedback && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            feedback.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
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

      {items.length === 0 ? (
        <div className="cp-card rounded-2xl border-dashed p-14 text-center">
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: 'var(--cp-primary-soft)',
              color: 'var(--cp-primary)',
            }}
          >
            <ImageIcon className="h-7 w-7" />
          </div>
          <h2 className="cp-heading mt-4 text-base">
            មិនទាន់មានរូបភាព ឬវីដេអូទេ · No Media Uploaded Yet
          </h2>
          <p className="mt-1 text-xs text-[var(--cp-text-secondary)]">
            ចុចប៊ូតុង <strong>Upload Media</strong> ខាងលើ ដើម្បីបន្ថែមរូបភាព ឬវីដេអូដំបូងរបស់អ្នក។
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <div key={item.id} className="cp-card overflow-hidden rounded-2xl">
              <div className="relative flex h-44 items-center justify-center bg-slate-900">
                {item.type === 'image' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt={item.filename ?? 'Uploaded media'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-white">
                    <Film className="h-8 w-8 text-blue-400" />
                    <span className="text-xs font-semibold">{item.mime_type}</span>
                  </div>
                )}
                <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                  {item.type === 'image' ? (
                    <ImageIcon className="h-3 w-3" />
                  ) : (
                    <Film className="h-3 w-3" />
                  )}
                  {item.type.toUpperCase()}
                </span>
              </div>

              <div className="p-4">
                <div className="truncate text-xs font-semibold text-[var(--cp-text)]">
                  {item.filename ?? item.id}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--cp-text-muted)]">
                  <span>{formatBytes(item.size_bytes)}</span>
                  <span>{formatPhnomPenhDateTime(item.created_at)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(item.url);
                    setCopiedId(item.id);
                    setTimeout(() => setCopiedId(null), 1500);
                  }}
                  className="cp-btn-secondary mt-3 min-h-[40px] w-full cursor-pointer py-1.5 text-xs"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copiedId === item.id ? 'Copied!' : 'Copy Link'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
