'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Film,
  Link2,
  Loader2,
  Scissors,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

type AspectRatio = '9:16' | '1:1' | '16:9';
type WatermarkPos = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

const POSITION_CLASSES: Record<WatermarkPos, string> = {
  'top-left': 'left-3 top-3',
  'top-right': 'right-3 top-3',
  'bottom-left': 'bottom-3 left-3',
  'bottom-right': 'bottom-3 right-3',
};

export function VideoEditorTool() {
  const router = useRouter();
  const [sourceTab, setSourceTab] = useState<'link' | 'upload'>('link');
  const [videoLinkInput, setVideoLinkInput] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isObjectUrl, setIsObjectUrl] = useState(false);

  const [aspect, setAspect] = useState<AspectRatio>('9:16');
  const [blurBg, setBlurBg] = useState(true);
  const [watermarkText, setWatermarkText] = useState('@StudioPost');
  const [watermarkPos, setWatermarkPos] = useState<WatermarkPos>('top-right');
  const [watermarkOpacity, setWatermarkOpacity] = useState(85);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl && isObjectUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl, isObjectUrl]);

  const handleVideoPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (videoUrl && isObjectUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(f);
    setVideoUrl(URL.createObjectURL(f));
    setIsObjectUrl(true);
    setNotice(null);
  };

  const handleLoadFromLink = () => {
    const trimmed = videoLinkInput.trim();
    if (!trimmed) {
      setNotice({ type: 'error', text: 'សូមបញ្ចូលតំណវីដេអូជាមុនសិន!' });
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('invalid');
      if (videoUrl && isObjectUrl) URL.revokeObjectURL(videoUrl);
      setVideoFile(null);
      setVideoUrl(trimmed);
      setIsObjectUrl(false);
      setNotice({
        type: 'success',
        text: 'បានផ្ទុកតំណវីដេអូរួចរាល់! សូមកែខ្នាត Blur, Crop ឬ Logo ខាងក្រោម។',
      });
    } catch {
      setNotice({ type: 'error', text: 'តំណ URL មិនត្រឹមត្រូវទេ (ត្រូវចាប់ផ្ដើមដោយ https://)' });
    }
  };

  const handleSendToComposer = async () => {
    if (!videoFile) {
      router.push('/composer?type=video');
      return;
    }
    setSending(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', videoFile);
      const res = await fetch('/api/media/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Upload failed');
      router.push(`/composer?type=video&mediaId=${encodeURIComponent(data.item.id)}`);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to send video to Composer.',
      });
      setSending(false);
    }
  };

  const previewFrameClass =
    aspect === '9:16'
      ? 'aspect-[9/16] max-w-[260px]'
      : aspect === '1:1'
        ? 'aspect-square max-w-[330px]'
        : 'aspect-video max-w-full';

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3.5">
        <span className="cp-icon-amber flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl">
          <Scissors className="h-5 w-5" />
        </span>
        <div>
          <h1 className="cp-heading text-2xl">កែ Video</h1>
          <p className="text-xs text-[var(--cp-text-muted)]">
            កាត់ខ្នាត 9:16 / 1:1 / 16:9, បើក Blur Background និងដាក់ Text/Logo Watermark មុនផ្ញើទៅ
            Composer
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between rounded-xl px-4 py-3 text-sm ${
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
        {/* Left Controls Column matching video 00:30 */}
        <div className="cp-card space-y-5 rounded-2xl p-6 lg:col-span-6">
          <div>
            <h2 className="cp-heading text-sm">បញ្ចូលវីដេអូរបស់អ្នក</h2>
            <p className="text-[11px] text-[var(--cp-text-muted)]">
              ពី Link ឬផ្ទុកវីដេអូផ្ទាល់ (MP4 / MOV)
            </p>

            {/* From Link / Upload Tabs matching video 00:30 */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSourceTab('link')}
                style={
                  sourceTab === 'link'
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
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>From Link</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('upload')}
                style={
                  sourceTab === 'upload'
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
                className="flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl border text-xs font-semibold transition"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Upload</span>
              </button>
            </div>

            {sourceTab === 'link' ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input
                  value={videoLinkInput}
                  onChange={(e) => setVideoLinkInput(e.target.value)}
                  placeholder="Paste Facebook or direct video link..."
                  className="cp-input h-10 text-xs"
                />
                <button
                  type="button"
                  onClick={handleLoadFromLink}
                  className="cp-btn-primary h-10 shrink-0 px-4 text-xs"
                >
                  Get Video
                </button>
              </div>
            ) : (
              <label className="cp-btn-secondary mt-3 min-h-[44px] w-full cursor-pointer px-4 py-2 text-xs">
                <Upload className="h-4 w-4 text-[var(--cp-primary)]" />
                <span className="truncate">
                  {videoFile ? videoFile.name : 'ជ្រើសរើសឯកសារវីដេអូ (MP4, MOV)...'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime"
                  className="hidden"
                  onChange={handleVideoPick}
                />
              </label>
            )}
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold text-[var(--cp-text-secondary)]">
              ខ្នាតវីដេអូ · Aspect Ratio Crop
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: '9:16', label: '9:16', sub: 'Reels / Story' },
                  { id: '1:1', label: '1:1', sub: 'Square Feed' },
                  { id: '16:9', label: '16:9', sub: 'Landscape' },
                ] as const
              ).map((r) => {
                const active = aspect === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setAspect(r.id)}
                    style={
                      active
                        ? {
                            borderColor: '#7C3AED',
                            backgroundColor: 'var(--cp-primary-soft)',
                            color: 'var(--cp-primary-soft-text)',
                          }
                        : undefined
                    }
                    className="cp-surface-subtle flex min-h-[54px] cursor-pointer flex-col items-center justify-center rounded-xl p-2 text-xs font-semibold transition"
                  >
                    <span>{r.label}</span>
                    <span className="text-[10px] opacity-75">{r.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="cp-surface-subtle flex items-center justify-between rounded-xl px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-[var(--cp-text)]">Blur Background</div>
              <div className="text-[11px] text-[var(--cp-text-muted)]">
                បន្ថែមផ្ទៃព្រិលស្អាតខាងក្រោយវីដេអូ
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={blurBg}
              onClick={() => setBlurBg((v) => !v)}
              className={`relative inline-flex h-6 w-11 cursor-pointer items-center rounded-full transition-colors ${
                blurBg ? 'bg-[var(--cp-primary)]' : 'bg-slate-400/50 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  blurBg ? 'translate-x-5.5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-[var(--cp-text-secondary)]">
              Text / Logo Watermark
            </label>
            <input
              value={watermarkText}
              onChange={(e) => setWatermarkText(e.target.value)}
              placeholder="@YourPageName"
              className="cp-input"
            />

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'top-left', label: 'Top Left' },
                  { id: 'top-right', label: 'Top Right' },
                  { id: 'bottom-left', label: 'Bottom Left' },
                  { id: 'bottom-right', label: 'Bottom Right' },
                ] as const
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => setWatermarkPos(pos.id)}
                  className={`min-h-[36px] cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    watermarkPos === pos.id ? 'cp-badge-indigo' : 'cp-btn-secondary'
                  }`}
                >
                  {pos.label}
                </button>
              ))}
            </div>

            <div>
              <div className="mb-1 flex justify-between text-[11px] text-[var(--cp-text-muted)]">
                <span>Watermark Opacity</span>
                <span>{watermarkOpacity}%</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={watermarkOpacity}
                onChange={(e) => setWatermarkOpacity(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={sending}
            onClick={handleSendToComposer}
            className="cp-btn-primary min-h-[44px] w-full px-5 py-2.5 text-sm"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            <span>{sending ? 'កំពុងផ្ញើ...' : 'ផ្ញើទៅ Composer'}</span>
          </button>
        </div>

        {/* Right Live Preview Stage matching video 00:30 */}
        <div className="cp-card flex flex-col items-center justify-center rounded-2xl p-6 lg:col-span-6">
          <div className="mb-4 flex w-full items-center justify-between text-xs text-[var(--cp-text-muted)]">
            <span className="font-semibold text-[var(--cp-text)]">
              បង្ហាញ Video ({aspect})
            </span>
            <span>Blur · Crop · Text · Logo</span>
          </div>

          <div
            className={`relative mx-auto flex w-full items-center justify-center overflow-hidden rounded-2xl bg-black shadow-2xl transition-all duration-200 ${previewFrameClass}`}
          >
            {blurBg && (
              <div className="pointer-events-none absolute inset-0 scale-125 bg-gradient-to-br from-indigo-600/50 via-purple-600/40 to-amber-500/40 blur-2xl" />
            )}

            {videoUrl ? (
              <video
                src={videoUrl}
                controls
                className="relative z-10 max-h-full max-w-full rounded-lg object-contain"
              />
            ) : (
              <div className="relative z-10 px-6 text-center text-white/85">
                <div className="cp-icon-purple mx-auto flex h-14 w-14 items-center justify-center rounded-2xl">
                  <Film className="h-7 w-7" />
                </div>
                <div className="mt-3 text-sm font-bold">បង្ហាញ Video</div>
                <div className="mt-1 text-xs text-white/60">Blur · Crop · Text · Logo</div>
              </div>
            )}

            {watermarkText.trim() && (
              <div
                style={{ opacity: watermarkOpacity / 100 }}
                className={`pointer-events-none absolute z-20 inline-flex items-center gap-1 rounded-lg bg-black/55 px-2.5 py-1 text-xs font-bold text-white backdrop-blur-xs ${POSITION_CLASSES[watermarkPos]}`}
              >
                <Sparkles className="h-3 w-3 text-amber-400" />
                <span>{watermarkText}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
