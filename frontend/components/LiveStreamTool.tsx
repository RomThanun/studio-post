'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Eye, EyeOff, Loader2, Radio, Tv, X } from 'lucide-react';
import type { ClientPage } from '@/frontend/lib/types';

export function LiveStreamTool() {
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [selectedPageId, setSelectedPageId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [liveVideoId, setLiveVideoId] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState('');
  const [streamKey, setStreamKey] = useState('');
  const [revealKey, setRevealKey] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    fetch('/api/pages')
      .then((r) => (r.ok ? r.json() : { pages: [] }))
      .then((d) => {
        const list: ClientPage[] = d.pages ?? [];
        setPages(list);
        const first = list.find((p) => p.status === 'connected') ?? list[0];
        if (first) setSelectedPageId(first.id);
      })
      .catch(() => undefined);
  }, []);

  const copyText = (field: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleCreateLiveSession = async () => {
    if (!selectedPageId || !title.trim()) {
      setStatusNotice({
        type: 'error',
        text: 'សូមជ្រើសរើស Facebook Page និងបញ្ចូលចំណងជើងផ្សាយផ្ទាល់ជាមុនសិន!',
      });
      return;
    }

    setCreating(true);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/live/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pageId: selectedPageId,
          title: title.trim(),
          description: description.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'មិនអាចបង្កើត Live Stream session បានទេ។');
      }

      setLiveVideoId(data.id ?? null);
      setStreamUrl(data.streamUrl ?? '');
      setStreamKey(data.streamKey ?? '');
      setStatusNotice({
        type: 'success',
        text: `បានបង្កើត Live Stream Session លើ "${data.pageName}" រួចរាល់! សូម Copy Server URL និង Stream Key ដាក់ចូល OBS Studio។`,
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'មិនអាចបង្កើត Live session បានទេ។',
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="cp-card flex items-center gap-3.5 rounded-2xl p-6">
        <span className="cp-icon-red flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
          <Radio className="h-6 w-6" />
        </span>
        <div>
          <h1 className="cp-heading text-2xl">ផ្សាយផ្ទាល់ · Facebook Live Setup</h1>
          <p className="text-sm text-[var(--cp-text-secondary)]">
            រៀបចំចំណងជើង ការពិពណ៌នា និងទាញយក RTMPS Server URL + Stream Key ពិតពី Meta Graph API
            សម្រាប់ OBS / Prism Live
          </p>
        </div>
      </div>

      {statusNotice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
            statusNotice.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="rounded-lg p-1 opacity-75 hover:opacity-100"
            aria-label="Dismiss"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="cp-card space-y-4 rounded-2xl p-6 lg:col-span-7">
          <h2 className="cp-heading text-base">ព័ត៌មានផ្សាយផ្ទាល់ · Stream Details</h2>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              ជ្រើសរើស Facebook Page
            </label>
            {pages.length === 0 ? (
              <div className="cp-surface-subtle rounded-xl border-dashed p-4 text-xs text-[var(--cp-text-muted)]">
                មិនទាន់មាន Page ភ្ជាប់ទេ —{' '}
                <Link
                  href="/accounts/connect"
                  className="font-semibold text-[var(--cp-primary)] hover:underline"
                >
                  ភ្ជាប់គណនី Facebook ឥឡូវនេះ
                </Link>
              </div>
            ) : (
              <select
                value={selectedPageId}
                onChange={(e) => setSelectedPageId(e.target.value)}
                className="cp-input"
              >
                {pages.map((pg) => (
                  <option key={pg.id} value={pg.id}>
                    {pg.name} ({pg.status})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              ចំណងជើងផ្សាយផ្ទាល់ · Stream Title
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ឧ. ផ្សាយផ្ទាល់ពិសេស — លក់បញ្ចុះតម្លៃដ៏អស្ចារ្យ! 🔥"
              className="cp-input"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              ការពិពណ៌នា · Description
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="សរសេរការពិពណ៌នាអំពីការផ្សាយផ្ទាល់របស់អ្នក..."
              className="cp-input"
            />
          </div>

          <button
            type="button"
            disabled={creating || !selectedPageId || !title.trim()}
            onClick={handleCreateLiveSession}
            className="cp-btn-primary min-h-[44px] w-full cursor-pointer px-5 py-2.5 text-sm"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radio className="h-4 w-4" />}
            <span>{creating ? 'កំពុងភ្ជាប់ទៅ Meta Graph API...' : 'បង្កើត Live Stream Session'}</span>
          </button>
        </div>

        {/* RTMP Credentials Panel */}
        <div className="cp-card space-y-4 rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="cp-heading flex items-center gap-2 text-base">
              <Tv className="h-4.5 w-4.5 text-rose-500" />
              RTMP Encoder Settings
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                streamKey ? 'cp-badge-emerald' : 'cp-badge-neutral'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  streamKey ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {streamKey ? 'Session Ready' : 'Waiting'}
            </span>
          </div>

          {!streamKey ? (
            <div className="cp-surface-subtle rounded-xl border-dashed p-5 text-center text-xs text-[var(--cp-text-muted)]">
              ចុច <strong>&ldquo;បង្កើត Live Stream Session&rdquo;</strong> ដើម្បីទទួលបាន RTMPS Server
              URL និង Stream Key ផ្លូវការពី Facebook Graph API។
            </div>
          ) : (
            <>
              {liveVideoId && (
                <div className="text-[11px] text-[var(--cp-text-muted)]">
                  Meta Live Video ID:{' '}
                  <code className="font-mono text-[var(--cp-text)]">{liveVideoId}</code>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                  RTMP Server URL
                </label>
                <div className="flex gap-2">
                  <input readOnly value={streamUrl} className="cp-input font-mono text-xs" />
                  <button
                    type="button"
                    onClick={() => copyText('url', streamUrl)}
                    className="cp-btn-secondary min-h-[42px] shrink-0 cursor-pointer px-3 text-xs"
                  >
                    {copiedField === 'url' ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    <span>{copiedField === 'url' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                  Stream Key (Meta Live Video)
                </label>
                <div className="flex gap-2">
                  <input
                    readOnly
                    type={revealKey ? 'text' : 'password'}
                    value={streamKey}
                    className="cp-input font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setRevealKey((v) => !v)}
                    className="cp-header-control h-11 w-11 shrink-0 cursor-pointer px-0"
                    aria-label={revealKey ? 'Hide stream key' : 'Show stream key'}
                  >
                    {revealKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText('key', streamKey)}
                    className="cp-btn-secondary min-h-[42px] shrink-0 cursor-pointer px-3 text-xs"
                  >
                    {copiedField === 'key' ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="cp-surface-subtle rounded-xl p-4 text-xs leading-relaxed text-[var(--cp-text-secondary)]">
            <div className="font-semibold text-[var(--cp-text)]">របៀបប្រើជាមួយ OBS Studio:</div>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4">
              <li>បំពេញចំណងជើង ហើយចុច &ldquo;បង្កើត Live Stream Session&rdquo;។</li>
              <li>បើក OBS → Settings → Stream → ជ្រើស Service: Custom។</li>
              <li>បិទភ្ជាប់ Server URL និង Stream Key ហើយចុច Start Streaming។</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
