'use client';

import React, { useEffect, useState } from 'react';
import {
  Activity,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MessageSquareReply,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import type { ClientAuditLog } from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

function describeAction(action: string): {
  label: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  if (action.includes('oauth.facebook')) {
    return { label: 'Connected Facebook Pages', badgeClass: 'cp-badge-emerald', icon: CheckCircle2 };
  }
  if (action.includes('page.reconnected') || action.includes('pages.refreshed')) {
    return { label: 'Reconnected Page', badgeClass: 'cp-badge-emerald', icon: RefreshCw };
  }
  if (action.includes('page.disconnected')) {
    return { label: 'Disconnected Page', badgeClass: 'cp-badge-rose', icon: Trash2 };
  }
  if (action.includes('post.published') || action.includes('post.retry')) {
    return { label: 'Published Post', badgeClass: 'cp-badge-blue', icon: Send };
  }
  if (action.includes('post.scheduled')) {
    return { label: 'Scheduled Post', badgeClass: 'cp-badge-indigo', icon: CalendarClock };
  }
  if (action.includes('rule.') || action.includes('autoreply.')) {
    return { label: 'Auto-Reply Activity', badgeClass: 'cp-badge-blue', icon: MessageSquareReply };
  }
  if (action.includes('media.uploaded')) {
    return { label: 'Uploaded Media', badgeClass: 'cp-badge-neutral', icon: Upload };
  }
  return { label: action, badgeClass: 'cp-badge-neutral', icon: Shield };
}

export function ActivityLogsView() {
  const [logs, setLogs] = useState<ClientAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/audit-logs');
      const data = await res.json();
      if (res.ok) {
        setLogs(data.logs ?? []);
      }
    } catch {
      // Keep existing logs on transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="cp-card rounded-2xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--cp-primary-soft)',
                color: 'var(--cp-primary)',
              }}
            >
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="cp-heading text-2xl">
                Activity Log · ប្រវត្តិសកម្មភាព
              </h1>
              <p className="mt-1 text-sm text-[var(--cp-text-secondary)]">
                តាមដានរាល់សកម្មភាពសំខាន់ៗក្នុងគណនីរបស់អ្នក · Track recent logins, page connections,
                posts, and auto-reply changes.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void load()}
            className="cp-btn-secondary min-h-[44px] cursor-pointer self-start px-4 py-2 text-xs sm:self-center"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="cp-card overflow-hidden rounded-2xl">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-[var(--cp-text-muted)]">
            <Loader2 className="h-4 w-4 animate-spin text-[var(--cp-primary)]" />
            Loading activity history…
          </div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-sm text-[var(--cp-text-muted)]">
            No activity recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-[var(--cp-border)]">
            {logs.map((log) => {
              const info = describeAction(log.action);
              const Icon = info.icon;
              return (
                <div
                  key={log.id}
                  className="flex flex-col gap-2 px-5 py-4 transition hover:bg-[var(--cp-control-hover)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${info.badgeClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--cp-text)]">
                          {info.label}
                        </span>
                        <code className="cp-badge-neutral rounded px-1.5 py-0.5 text-[10px]">
                          {log.action}
                        </code>
                      </div>
                      <div className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
                        {formatPhnomPenhDateTime(log.created_at)}
                        {log.ip_address ? ` · IP ${log.ip_address}` : ''}
                      </div>
                    </div>
                  </div>
                  {log.object_ref && (
                    <code className="cp-badge-neutral self-start rounded-lg px-2.5 py-1 text-[11px] sm:self-center">
                      {log.object_ref}
                    </code>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
