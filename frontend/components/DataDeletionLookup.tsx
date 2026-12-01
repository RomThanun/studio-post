'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Search } from 'lucide-react';

interface DeletionLookupResult {
  found: boolean;
  confirmation_code: string;
  status?: string;
  requested_at?: string;
  completed_at?: string;
  error?: string;
}

export function DataDeletionLookup() {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<DeletionLookupResult | null>(null);
  const [loading, setLoading] = useState(false);

  const checkCode = async (targetCode: string) => {
    const clean = targetCode.trim();
    if (!clean) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/meta/data-deletion?code=${encodeURIComponent(clean)}`);
      const data = (await res.json()) as DeletionLookupResult;
      setResult(data);
    } catch {
      setResult({ found: false, confirmation_code: clean, error: 'Lookup failed.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const queryCode = new URLSearchParams(window.location.search).get('code');
    if (queryCode) {
      setCode(queryCode);
      void checkCode(queryCode);
    }
  }, []);

  return (
    <div className="cp-surface-subtle mt-6 rounded-2xl p-5">
      <h2 className="cp-heading text-base">Check Data Deletion Confirmation Code</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void checkCode(code);
        }}
        className="mt-3 flex flex-col gap-2 sm:flex-row"
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Enter confirmation code (e.g. del_...)"
          className="cp-input flex-1"
        />
        <button
          type="submit"
          disabled={loading}
          className="cp-btn-primary cursor-pointer px-4 py-2.5 text-sm"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Check Status
        </button>
      </form>

      {result && (
        <div
          className="cp-animate-in mt-3 rounded-xl p-3.5 text-sm"
          style={{
            backgroundColor: 'var(--cp-surface)',
            border: '1px solid var(--cp-border)',
          }}
        >
          {result.found ? (
            <div className="flex items-start gap-2 text-[var(--cp-emerald-text)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">
                  Deletion {result.status?.toUpperCase()} ({result.confirmation_code})
                </div>
                <div className="text-xs text-[var(--cp-text-secondary)]">
                  Completed at: {result.completed_at ?? result.requested_at}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[var(--cp-rose-text)]">
              {result.error ?? `No deletion request found for code "${result.confirmation_code}".`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
