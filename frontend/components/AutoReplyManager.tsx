'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  FlaskConical,
  Inbox,
  Loader2,
  MapPin,
  MessageSquareReply,
  Pencil,
  Phone,
  Plus,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  ThumbsUp,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ClientComment,
  ClientCommentRule,
  ClientPage,
  RuleMatchType,
} from '@/frontend/lib/types';
import { formatPhnomPenhDateTime } from '@/frontend/lib/timezone';

const CAMBODIA_PHONE_REGEX = '0[1-9][0-9]{7,8}';

type FriendlyMatchMode = 'keyword' | 'phone_auto' | 'any' | 'keyword_exact' | 'custom_regex';

interface QuickTemplate {
  id: string;
  label: string;
  sublabel: string;
  mode: FriendlyMatchMode;
  keywords: string[];
  replyText: string;
  icon: React.ComponentType<{ className?: string }>;
}

const QUICK_START_TEMPLATES: QuickTemplate[] = [
  {
    id: 'price',
    label: 'សួរតម្លៃ (Price)',
    sublabel: 'price, hm, តម្លៃ, ប៉ុន្មាន',
    mode: 'keyword',
    keywords: ['price', 'hm', 'តម្លៃ', 'ប៉ុន្មាន'],
    replyText:
      'សួស្តី {{user_name}}! អរគុណសម្រាប់ការសាកសួរតម្លៃពី {{page_name}}។ ក្រុមការងារបានផ្ញើព័ត៌មានលម្អិតចូល Inbox រួចហើយណាបង!',
    icon: Tag,
  },
  {
    id: 'location',
    label: 'សួរទីតាំង (Location)',
    sublabel: 'location, ទីតាំង, នៅណា',
    mode: 'keyword',
    keywords: ['location', 'ទីតាំង', 'នៅណា', 'address'],
    replyText:
      'សួស្តី {{user_name}}! ទីតាំងរបស់ {{page_name}} ស្ថិតនៅភ្នំពេញ បើកជារៀងរាល់ថ្ងៃម៉ោង 8:00 ព្រឹក - 8:00 យប់។ សូមឆែក Inbox សម្រាប់ផែនទីណាបង!',
    icon: MapPin,
  },
  {
    id: 'thanks',
    label: 'អរគុណ (Thank You)',
    sublabel: 'thanks, thank you, អរគុណ',
    mode: 'keyword',
    keywords: ['thanks', 'thank you', 'អរគុណ'],
    replyText:
      'អរគុណច្រើន {{user_name}} សម្រាប់ការគាំទ្រ {{page_name}}! បើមានសំណួរបន្ថែម អាចសួរបានគ្រប់ពេលណាបង។',
    icon: ThumbsUp,
  },
];

interface SimulationOutcome {
  id: string;
  commentText: string;
  pageName: string;
  replied: boolean;
  ruleName?: string;
  replyText?: string;
  reason?: string;
  delayMs?: number;
}

function getFriendlyMatchLabel(rule: ClientCommentRule): string {
  if (rule.match_type === 'any') return 'Any Comment';
  if (rule.match_type === 'keyword_exact') return 'Exact Keyword';
  if (rule.match_type === 'regex') {
    if (rule.keywords_json.includes(CAMBODIA_PHONE_REGEX)) {
      return 'Phone Auto-Detect';
    }
    return 'Advanced Pattern';
  }
  return 'Keyword';
}

function formatReasonLabel(reason?: string): string {
  switch (reason) {
    case 'page_not_connected':
      return 'This Page is expired or disconnected. Reconnect it in Pages Manager first.';
    case 'banned_word_blocked':
      return 'Skipped because this comment contains a Banned Word.';
    case 'self_comment_loop_guard':
      return 'Ignored because this comment was posted by your own Page.';
    case 'page_rate_cap_reached':
      return 'Hourly anti-spam limit reached for this Page.';
    case 'no_matching_rule':
      return 'No active rule matched — saved in Comment Inbox for manual review.';
    case 'already_replied':
      return 'Already replied once (prevents duplicate replies).';
    default:
      return reason ? `No auto-reply sent (${reason}).` : 'No active rule matched.';
  }
}

export function AutoReplyManager() {
  const [tab, setTab] = useState<'rules' | 'inbox'>('rules');
  const [pages, setPages] = useState<ClientPage[]>([]);
  const [rules, setRules] = useState<ClientCommentRule[]>([]);
  const [comments, setComments] = useState<ClientComment[]>([]);
  const [inboxFilter, setInboxFilter] = useState<'unmatched' | 'all'>('unmatched');
  const [rulesPageFilter, setRulesPageFilter] = useState<string>('all');

  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [pageId, setPageId] = useState('');
  const [name, setName] = useState('');
  const [matchMode, setMatchMode] = useState<FriendlyMatchMode>('keyword');
  const [showAdvancedMatch, setShowAdvancedMatch] = useState(false);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordDraft, setKeywordDraft] = useState('');
  const [replyText, setReplyText] = useState('');
  const [antiSpamDelayEnabled, setAntiSpamDelayEnabled] = useState(true);
  const [savingRule, setSavingRule] = useState(false);

  // Collapsible Anti-Spam Protection card to keep form compact
  const [showProtectionPanel, setShowProtectionPanel] = useState(false);
  const [bannedWords, setBannedWords] = useState<string[]>([]);
  const [bannedDraft, setBannedDraft] = useState('');
  const [maxRepliesHour, setMaxRepliesHour] = useState(20);
  const [savingProtection, setSavingProtection] = useState(false);

  // Sandbox comment tester
  const [testCommentText, setTestCommentText] = useState('បង តម្លៃប៉ុន្មាន?');
  const [simulating, setSimulating] = useState(false);
  const [simulation, setSimulation] = useState<SimulationOutcome | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const replyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const initializedPageRef = useRef(false);

  const loadAll = useCallback(async () => {
    try {
      const [pagesRes, rulesRes, cmtRes] = await Promise.all([
        fetch('/api/pages'),
        fetch('/api/rules'),
        fetch(`/api/comments?filter=${inboxFilter}`),
      ]);
      const pData = await pagesRes.json();
      const rData = await rulesRes.json();
      const cData = await cmtRes.json();

      const loadedPages: ClientPage[] = pData.pages ?? [];
      setPages(loadedPages);
      setRules(rData.rules ?? []);
      setComments(cData.comments ?? []);

      if (loadedPages.length > 0 && !initializedPageRef.current) {
        initializedPageRef.current = true;
        const first = loadedPages.find((p) => p.status === 'connected') ?? loadedPages[0]!;
        setPageId(first.id);
        setBannedWords(first.banned_words);
        setMaxRepliesHour(first.max_replies_per_hour);
      }
    } catch {
      setNotice({ type: 'error', text: 'Unable to load auto-reply data. Please refresh.' });
    }
  }, [inboxFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectPage = (newId: string) => {
    setPageId(newId);
    const p = pages.find((item) => item.id === newId);
    if (p) {
      setBannedWords(p.banned_words);
      setMaxRepliesHour(p.max_replies_per_hour);
    }
  };

  const commitKeywordTokens = (raw: string) => {
    const tokens = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setKeywords((prev) => Array.from(new Set([...prev, ...tokens])));
    setKeywordDraft('');
  };

  const handleKeywordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commitKeywordTokens(keywordDraft);
    } else if (e.key === 'Backspace' && keywordDraft === '' && keywords.length > 0) {
      setKeywords((prev) => prev.slice(0, -1));
    }
  };

  const commitBannedTokens = (raw: string) => {
    const tokens = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    setBannedWords((prev) => Array.from(new Set([...prev, ...tokens])));
    setBannedDraft('');
  };

  const insertVariableChip = (variableToken: string) => {
    const el = replyTextareaRef.current;
    if (!el) {
      setReplyText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${variableToken}`);
      return;
    }
    const start = el.selectionStart ?? replyText.length;
    const end = el.selectionEnd ?? replyText.length;
    const next = replyText.slice(0, start) + variableToken + replyText.slice(end);
    setReplyText(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + variableToken.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const applyTemplate = (tpl: QuickTemplate) => {
    setEditingRuleId(null);
    setName(tpl.label);
    setMatchMode(tpl.mode);
    setKeywords(tpl.keywords);
    setKeywordDraft('');
    setReplyText(tpl.replyText);
    setNotice({
      type: 'success',
      text: `Loaded "${tpl.label}" — review and click Save Rule.`,
    });
  };

  const startEditRule = (rule: ClientCommentRule) => {
    setEditingRuleId(rule.id);
    setPageId(rule.page_id);
    setName(rule.name);
    if (rule.match_type === 'any') {
      setMatchMode('any');
      setKeywords([]);
    } else if (rule.match_type === 'keyword_exact') {
      setShowAdvancedMatch(true);
      setMatchMode('keyword_exact');
      setKeywords(rule.keywords_json);
    } else if (rule.match_type === 'regex') {
      if (
        rule.keywords_json.length === 1 &&
        rule.keywords_json[0] === CAMBODIA_PHONE_REGEX
      ) {
        setMatchMode('phone_auto');
        setKeywords([]);
      } else {
        setShowAdvancedMatch(true);
        setMatchMode('custom_regex');
        setKeywords(rule.keywords_json);
      }
    } else {
      setMatchMode('keyword');
      setKeywords(rule.keywords_json);
    }
    setKeywordDraft('');
    setReplyText(rule.reply_text);
    setNotice(null);
  };

  const resetForm = () => {
    setEditingRuleId(null);
    setName('');
    setMatchMode('keyword');
    setKeywords([]);
    setKeywordDraft('');
    setReplyText('');
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (!editingRuleId && !pageId) {
      setNotice({
        type: 'error',
        text: 'សូមភ្ជាប់ Facebook Page ជាមុនសិន · Please connect a Facebook Page first.',
      });
      return;
    }

    let apiMatchType: RuleMatchType = 'keyword_contains';
    let finalKeywords: string[] = [];

    if (matchMode === 'any') {
      apiMatchType = 'any';
      finalKeywords = [];
    } else if (matchMode === 'phone_auto') {
      apiMatchType = 'regex';
      finalKeywords = [CAMBODIA_PHONE_REGEX];
    } else {
      apiMatchType =
        matchMode === 'keyword_exact'
          ? 'keyword_exact'
          : matchMode === 'custom_regex'
            ? 'regex'
            : 'keyword_contains';
      const pendingTokens = keywordDraft
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      finalKeywords = Array.from(new Set([...keywords, ...pendingTokens]));
      if (finalKeywords.length === 0) {
        setNotice({
          type: 'error',
          text: 'សូមបន្ថែមពាក្យគន្លឹះយ៉ាងតិច ១ · Add at least one keyword and press Enter.',
        });
        return;
      }
    }

    setSavingRule(true);
    try {
      const endpoint = editingRuleId ? `/api/rules/${editingRuleId}` : '/api/rules';
      const method = editingRuleId ? 'PATCH' : 'POST';
      const body = editingRuleId
        ? { name, matchType: apiMatchType, keywords: finalKeywords, replyText }
        : {
            pageId,
            name,
            matchType: apiMatchType,
            keywords: finalKeywords,
            replyText,
            enabled: true,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to save rule.');

      resetForm();
      setNotice({
        type: 'success',
        text: editingRuleId
          ? 'បានកែប្រែច្បាប់ឆ្លើយស្វ័យប្រវត្តិ · Rule updated!'
          : 'បានបង្កើតច្បាប់ឆ្លើយស្វ័យប្រវត្តិ · Rule created & active!',
      });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save rule.',
      });
    } finally {
      setSavingRule(false);
    }
  };

  const toggleRule = async (rule: ClientCommentRule) => {
    await fetch(`/api/rules/${rule.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    await loadAll();
  };

  const removeRule = async (ruleId: string) => {
    await fetch(`/api/rules/${ruleId}`, { method: 'DELETE' });
    if (editingRuleId === ruleId) resetForm();
    await loadAll();
  };

  const saveAntiSpamSettings = async () => {
    if (!pageId) return;
    setSavingProtection(true);
    setNotice(null);
    const pending = bannedDraft
      .split(',')
      .map((w) => w.trim())
      .filter(Boolean);
    const merged = Array.from(new Set([...bannedWords, ...pending]));

    try {
      const res = await fetch(`/api/pages/${pageId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bannedWords: merged,
          maxRepliesPerHour: maxRepliesHour,
        }),
      });
      if (!res.ok) throw new Error('Failed to update protection settings.');
      setBannedWords(merged);
      setBannedDraft('');
      setNotice({ type: 'success', text: 'Updated Banned Words & hourly reply cap.' });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update settings.',
      });
    } finally {
      setSavingProtection(false);
    }
  };

  const runSandboxSimulation = async () => {
    if (!pageId || !testCommentText.trim()) return;
    setSimulating(true);
    setNotice(null);
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pageId, message: testCommentText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Simulation failed.');
      const r = data.result;
      const activePageName = pages.find((p) => p.id === pageId)?.name ?? 'Your Facebook Page';
      const renderedReply = r.replyText
        ? String(r.replyText)
            .replace(/\{\{user_name\}\}/g, 'អតិថិជន')
            .replace(/\{\{page_name\}\}/g, activePageName)
        : undefined;

      setSimulation({
        id: `${Date.now()}`,
        commentText: testCommentText,
        pageName: activePageName,
        replied: Boolean(r.replied),
        ruleName: r.ruleName,
        replyText: renderedReply,
        reason: r.reason,
        delayMs: r.delayMs,
      });
      await loadAll();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Simulation failed.',
      });
    } finally {
      setSimulating(false);
    }
  };

  const pageNameMap = new Map(pages.map((p) => [p.id, p.name]));
  const selectedPageName = pageNameMap.get(pageId) ?? pages[0]?.name ?? 'Your Facebook Page';
  const filteredRules =
    rulesPageFilter === 'all' ? rules : rules.filter((r) => r.page_id === rulesPageFilter);

  const needsKeywordChips =
    matchMode === 'keyword' || matchMode === 'keyword_exact' || matchMode === 'custom_regex';

  return (
    <div className="space-y-6">
      {/* Page Header Card */}
      <div className="cp-card rounded-2xl p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <h1 className="cp-heading text-2xl">
              Auto-Reply Engine · ឆ្លើយ Comment ស្វ័យប្រវត្តិ
            </h1>
            <p className="text-sm text-[var(--cp-text-secondary)]">
              ឆ្លើយតបអតិថិជនដោយស្វ័យប្រវត្តិទាំងភាសាខ្មែរ និងអង់គ្លេស · Reply to customer comments
              automatically and safely.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <span className="cp-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium">
                <ShieldCheck className="h-3.5 w-3.5" />
                សុវត្ថិភាពខ្ពស់ · Secure
              </span>
              <span
                title="Automatically pauses 5–15 seconds before replying and blocks banned spam words."
                className="cp-badge-blue inline-flex cursor-help items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--cp-primary)]" />
                Anti-Spam Active · ការពារ Spam
              </span>
            </div>
          </div>

          <div role="tablist" aria-label="Auto-Reply sections" className="cp-segmented self-start lg:self-center">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'rules'}
              data-active={tab === 'rules'}
              onClick={() => setTab('rules')}
              className="cp-segmented-item min-h-[38px] cursor-pointer"
            >
              <Zap
                className={`h-3.5 w-3.5 ${
                  tab === 'rules' ? 'text-[var(--cp-primary)]' : 'text-[var(--cp-text-muted)]'
                }`}
              />
              <span>Rules ({rules.length})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'inbox'}
              data-active={tab === 'inbox'}
              onClick={() => setTab('inbox')}
              className="cp-segmented-item min-h-[38px] cursor-pointer"
            >
              <Inbox
                className={`h-3.5 w-3.5 ${
                  tab === 'inbox' ? 'text-[var(--cp-primary)]' : 'text-[var(--cp-text-muted)]'
                }`}
              />
              <span>Comment Inbox ({comments.length})</span>
            </button>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`cp-animate-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
            notice.type === 'success' ? 'cp-badge-emerald' : 'cp-badge-rose'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-lg p-1 opacity-75 transition hover:opacity-100"
            aria-label="Dismiss notice"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {pages.length === 0 && (
        <div className="cp-card flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-[var(--cp-text-secondary)]">
            <strong className="text-[var(--cp-text)]">
              មិនទាន់មាន Facebook Page ភ្ជាប់នៅឡើយទេ · No Facebook Pages connected yet.
            </strong>{' '}
            សូមភ្ជាប់គណនី Facebook ជាមុនសិន ដើម្បីបង្កើតច្បាប់ Auto-Reply និងសាកល្បងឆ្លើយ Comment។
          </div>
          <Link
            href="/accounts/connect"
            className="cp-btn-facebook min-h-[38px] shrink-0 px-4 py-1.5 text-xs"
          >
            <span>ភ្ជាប់ Facebook ឥឡូវនេះ →</span>
          </Link>
        </div>
      )}

      {tab === 'rules' ? (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* LEFT COLUMN: Compact Create Rule Form + Collapsible Spam Shield */}
          <div className="space-y-4 lg:col-span-5">
            <form onSubmit={handleSaveRule} className="cp-card rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--cp-primary-soft)',
                      color: 'var(--cp-primary)',
                    }}
                  >
                    {editingRuleId ? <Pencil className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  </div>
                  <h2 className="cp-heading text-[15px]">
                    {editingRuleId ? 'Edit Auto-Reply Rule' : 'Create Auto-Reply Rule'}
                  </h2>
                </div>
                {editingRuleId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="cp-btn-secondary px-2.5 py-1 text-xs"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {/* Quick Template Pills */}
              {!editingRuleId && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {QUICK_START_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className="cp-header-control h-7 cursor-pointer rounded-full px-2.5 text-[11px]"
                    >
                      <Sparkles className="h-2.5 w-2.5 text-[var(--cp-primary)]" />
                      {tpl.label}
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-4 space-y-3.5">
                {/* Compact 2-col Page & Name on sm+ */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      Target Page
                    </label>
                    <select
                      value={pageId}
                      disabled={Boolean(editingRuleId) || pages.length === 0}
                      onChange={(e) => handleSelectPage(e.target.value)}
                      className="cp-input py-2"
                    >
                      {pages.length === 0 ? (
                        <option value="">មិនទាន់មាន Page ភ្ជាប់ · No Pages yet</option>
                      ) : (
                        pages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      Rule Name
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="ឧ. សួរតម្លៃ (Price)"
                      className="cp-input py-2"
                    />
                  </div>
                </div>

                {/* Beginner-Friendly Match Condition Selector */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-semibold text-[var(--cp-text-secondary)]">
                      When to Reply · លក្ខខណ្ឌឆ្លើយ
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedMatch((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-[var(--cp-text-muted)] transition hover:text-[var(--cp-text)]"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      {showAdvancedMatch ? 'Hide Advanced' : 'Advanced'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        { id: 'keyword', label: 'Keyword', khmer: 'ពាក្យគន្លឹះ', icon: Tag },
                        {
                          id: 'phone_auto',
                          label: 'Phone Detect',
                          khmer: 'ចាប់លេខទូរស័ព្ទ',
                          icon: Phone,
                        },
                        {
                          id: 'any',
                          label: 'Any Comment',
                          khmer: 'គ្រប់ Comment',
                          icon: MessageSquareReply,
                        },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = matchMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setMatchMode(opt.id)}
                          style={
                            active
                              ? {
                                  borderColor: 'var(--cp-primary)',
                                  backgroundColor: 'var(--cp-primary-soft)',
                                  color: 'var(--cp-primary-soft-text)',
                                }
                              : {
                                  borderColor: 'var(--cp-border)',
                                  backgroundColor: 'var(--cp-surface-muted)',
                                  color: 'var(--cp-text-secondary)',
                                }
                          }
                          className="flex min-h-[48px] cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition"
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span className="mt-1 text-[11px] font-semibold leading-tight">
                            {opt.label}
                          </span>
                          <span className="text-[10px] opacity-80">{opt.khmer}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Optional Advanced Modes (hidden by default for beginners) */}
                  {showAdvancedMatch && (
                    <div className="cp-animate-in mt-2 flex flex-wrap gap-2">
                      {(
                        [
                          { id: 'keyword_exact', label: 'Exact Keyword Only' },
                          { id: 'custom_regex', label: 'Custom Regex Pattern' },
                        ] as const
                      ).map((adv) => {
                        const active = matchMode === adv.id;
                        return (
                          <button
                            key={adv.id}
                            type="button"
                            onClick={() => setMatchMode(adv.id)}
                            className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                              active ? 'cp-badge-indigo' : 'cp-badge-neutral'
                            }`}
                          >
                            {adv.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Phone Auto-Detect Info Pill */}
                {matchMode === 'phone_auto' && (
                  <div className="cp-badge-blue flex items-center gap-2 rounded-xl px-3 py-2 text-xs">
                    <Phone className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      ចាប់លេខទូរស័ព្ទកម្ពុជាស្វ័យប្រវត្តិ (012, 099, 070, 088…) · Automatically
                      detects Cambodian phone numbers.
                    </span>
                  </div>
                )}

                {/* Keyword Chip Input */}
                {needsKeywordChips && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-[var(--cp-text-secondary)]">
                        {matchMode === 'custom_regex' ? 'Custom Pattern' : 'Keywords · ពាក្យគន្លឹះ'}
                      </label>
                      <span className="text-[11px] text-[var(--cp-text-muted)]">
                        Press Enter or comma
                      </span>
                    </div>
                    <div className="cp-input flex min-h-[42px] flex-wrap items-center gap-1.5 py-1.5">
                      {keywords.map((kw) => (
                        <span
                          key={kw}
                          className="cp-badge-blue inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                        >
                          <span>{kw}</span>
                          <button
                            type="button"
                            onClick={() => setKeywords((prev) => prev.filter((item) => item !== kw))}
                            className="rounded-full p-0.5 opacity-75 transition hover:opacity-100"
                            aria-label={`Remove keyword ${kw}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        value={keywordDraft}
                        onChange={(e) => setKeywordDraft(e.target.value)}
                        onKeyDown={handleKeywordKeyDown}
                        onBlur={() => commitKeywordTokens(keywordDraft)}
                        placeholder={
                          keywords.length === 0
                            ? 'Type price, តម្លៃ, ប៉ុន្មាន…'
                            : 'Add another…'
                        }
                        className="min-w-[110px] flex-1 bg-transparent py-0.5 text-sm text-[var(--cp-text)] placeholder:text-[var(--cp-text-muted)]"
                      />
                    </div>
                  </div>
                )}

                {/* Auto-Reply Text + Variable Chips */}
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                    <label className="text-xs font-semibold text-[var(--cp-text-secondary)]">
                      Auto-Reply Message
                    </label>
                    <div className="flex items-center gap-1">
                      {['{{user_name}}', '{{page_name}}'].map((token) => (
                        <button
                          key={token}
                          type="button"
                          onClick={() => insertVariableChip(token)}
                          className="cp-header-control h-6 cursor-pointer rounded-md px-2 font-mono text-[10px]"
                          style={{ color: 'var(--cp-primary-soft-text)' }}
                        >
                          + {token}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    ref={replyTextareaRef}
                    required
                    rows={3}
                    maxLength={2000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="សួស្តី {{user_name}}! ក្រុមការងារបានផ្ញើព័ត៌មានលម្អិតចូល Inbox រួចហើយណាបង!"
                    className="cp-input"
                  />
                  <div className="mt-0.5 flex justify-end text-[11px] text-[var(--cp-text-muted)]">
                    {replyText.length.toLocaleString()} / 2,000
                  </div>
                </div>

                {/* Compact Anti-Spam Delay Toggle */}
                <div className="cp-surface-subtle flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-[var(--cp-primary)]" />
                    <span className="text-xs font-semibold text-[var(--cp-text)]">
                      Auto-Reply Delay (5–15s anti-spam)
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={antiSpamDelayEnabled}
                    onClick={() => setAntiSpamDelayEnabled((v) => !v)}
                    className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                      antiSpamDelayEnabled ? 'bg-[var(--cp-primary)]' : 'bg-slate-400/50 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        antiSpamDelayEnabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={savingRule || (!editingRuleId && !pageId)}
                  className="cp-btn-primary min-h-[44px] w-full cursor-pointer px-4 py-2.5 text-sm"
                >
                  {savingRule ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving Rule…</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{editingRuleId ? 'Update Rule' : 'Save Auto-Reply Rule'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Collapsible Banned Words & Rate Protection Card (keeps vertical scroll super tidy) */}
            <div className="cp-card overflow-hidden rounded-2xl">
              <button
                type="button"
                onClick={() => setShowProtectionPanel((v) => !v)}
                className="flex min-h-[54px] w-full cursor-pointer items-center justify-between px-5 py-3.5 text-left transition hover:bg-[var(--cp-control-hover)]"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--cp-rose-soft)',
                      color: 'var(--cp-rose-text)',
                    }}
                  >
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--cp-text)]">
                      Banned Words &amp; Spam Limit
                    </div>
                    <div className="text-[11px] text-[var(--cp-text-muted)]">
                      {bannedWords.length} blocked words · Max {maxRepliesHour}/hr on{' '}
                      {selectedPageName}
                    </div>
                  </div>
                </div>
                <ChevronDown
                  className={`h-4 w-4 text-[var(--cp-text-muted)] transition-transform ${
                    showProtectionPanel ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {showProtectionPanel && (
                <div
                  className="cp-animate-in space-y-3.5 px-5 pb-5 pt-3"
                  style={{ borderTop: '1px solid var(--cp-border)' }}
                >
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      Banned Words (press Enter or comma)
                    </label>
                    <div className="cp-input flex min-h-[42px] flex-wrap items-center gap-1.5 py-1.5">
                      {bannedWords.map((w) => (
                        <span
                          key={w}
                          className="cp-badge-rose inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium"
                        >
                          {w}
                          <button
                            type="button"
                            onClick={() =>
                              setBannedWords((prev) => prev.filter((item) => item !== w))
                            }
                            className="rounded-full p-0.5 opacity-75 hover:opacity-100"
                            aria-label={`Remove banned word ${w}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                      <input
                        value={bannedDraft}
                        onChange={(e) => setBannedDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            commitBannedTokens(bannedDraft);
                          } else if (
                            e.key === 'Backspace' &&
                            !bannedDraft &&
                            bannedWords.length > 0
                          ) {
                            setBannedWords((prev) => prev.slice(0, -1));
                          }
                        }}
                        onBlur={() => commitBannedTokens(bannedDraft)}
                        placeholder="Add spam term…"
                        className="min-w-[100px] flex-1 bg-transparent py-0.5 text-sm text-[var(--cp-text)] placeholder:text-[var(--cp-text-muted)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--cp-text-secondary)]">
                      Max Auto-Replies / Hour
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={maxRepliesHour}
                      onChange={(e) => setMaxRepliesHour(Number(e.target.value))}
                      className="cp-input py-2"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingProtection || !pageId}
                    onClick={saveAntiSpamSettings}
                    className="cp-btn-secondary min-h-[42px] w-full cursor-pointer px-4 py-2 text-xs"
                  >
                    {savingProtection && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Save Protection Settings
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN: Configured Rules + Live Facebook Comment Sandbox */}
          <div className="space-y-6 lg:col-span-7">
            <div className="cp-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="cp-heading text-[15px]">Configured Rules · ច្បាប់ដែលបានកំណត់</h2>
                  <p className="text-xs text-[var(--cp-text-muted)]">
                    Toggle rules active or paused anytime
                  </p>
                </div>

                <select
                  aria-label="Filter rules by page"
                  value={rulesPageFilter}
                  onChange={(e) => setRulesPageFilter(e.target.value)}
                  className="cp-input w-auto py-1.5 text-xs font-medium"
                >
                  <option value="all">All Pages ({rules.length})</option>
                  {pages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({rules.filter((r) => r.page_id === p.id).length})
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-4">
                {filteredRules.length === 0 ? (
                  <div className="cp-surface-subtle rounded-2xl border-dashed px-5 py-8 text-center">
                    <div
                      className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
                      style={{
                        backgroundColor: 'var(--cp-primary-soft)',
                        color: 'var(--cp-primary)',
                      }}
                    >
                      <MessageSquareReply className="h-6 w-6" />
                    </div>
                    <h3 className="cp-heading mt-3 text-base">
                      No Auto-Reply Rules Yet · មិនទាន់មានច្បាប់ទេ
                    </h3>
                    <p className="mx-auto mt-1 max-w-md text-xs text-[var(--cp-text-secondary)]">
                      Click a Quick-Start Template below to fill the form automatically.
                    </p>

                    <div className="mt-5 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
                      {QUICK_START_TEMPLATES.map((tpl) => {
                        const Icon = tpl.icon;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => applyTemplate(tpl)}
                            className="cp-card flex cursor-pointer flex-col rounded-xl p-3.5 text-left transition-transform duration-150 hover:-translate-y-0.5"
                          >
                            <div
                              className="flex h-8 w-8 items-center justify-center rounded-lg"
                              style={{
                                backgroundColor: 'var(--cp-primary-soft)',
                                color: 'var(--cp-primary)',
                              }}
                            >
                              <Icon className="h-4 w-4" />
                            </div>
                            <div className="mt-2 text-xs font-semibold text-[var(--cp-text)]">
                              {tpl.label}
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[var(--cp-text-muted)]">
                              {tpl.sublabel}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredRules.map((rule) => {
                      const pgName = pageNameMap.get(rule.page_id) ?? 'Facebook Page';
                      const initials = pgName.slice(0, 1).toUpperCase();
                      const isEditing = editingRuleId === rule.id;
                      const isPhoneRule =
                        rule.match_type === 'regex' &&
                        rule.keywords_json.includes(CAMBODIA_PHONE_REGEX);
                      return (
                        <div
                          key={rule.id}
                          style={
                            isEditing
                              ? {
                                  borderColor: 'var(--cp-primary)',
                                  backgroundColor: 'var(--cp-primary-soft)',
                                }
                              : undefined
                          }
                          className="cp-surface-subtle rounded-xl p-4 transition"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex min-w-0 items-start gap-3">
                              <div
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                                style={{
                                  backgroundColor: 'var(--cp-primary-soft)',
                                  color: 'var(--cp-primary-soft-text)',
                                  border: '1px solid var(--cp-primary-soft-border)',
                                }}
                              >
                                {initials}
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-[var(--cp-text)]">
                                    {rule.name}
                                  </span>
                                  <span className="cp-badge-neutral rounded-full px-2 py-0.5 text-[11px] font-medium">
                                    {getFriendlyMatchLabel(rule)}
                                  </span>
                                  <span className="cp-badge-emerald inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
                                    <Zap className="h-2.5 w-2.5" />
                                    {rule.trigger_count}
                                  </span>
                                </div>
                                <div className="mt-0.5 text-xs text-[var(--cp-text-muted)]">
                                  {pgName}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={rule.enabled}
                                title={rule.enabled ? 'Active — click to pause' : 'Paused'}
                                onClick={() => toggleRule(rule)}
                                className={`relative inline-flex h-5.5 w-10 cursor-pointer items-center rounded-full transition-colors ${
                                  rule.enabled ? 'bg-[var(--cp-primary)]' : 'bg-slate-400/50 dark:bg-slate-700'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                                    rule.enabled ? 'translate-x-5' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditRule(rule)}
                                className="cp-header-control h-8 w-8 cursor-pointer px-0"
                                aria-label="Edit rule"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeRule(rule.id)}
                                className="cp-btn-soft-rose h-8 w-8 cursor-pointer px-0"
                                aria-label="Delete rule"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {isPhoneRule ? (
                            <div className="mt-2.5">
                              <span className="cp-badge-blue inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                                <Phone className="h-3 w-3" />
                                Cambodia Phone Number Auto-Detect
                              </span>
                            </div>
                          ) : rule.keywords_json.length > 0 ? (
                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              {rule.keywords_json.map((kw) => (
                                <span
                                  key={kw}
                                  className="cp-badge-blue rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                          ) : null}

                          <div
                            className="mt-2.5 rounded-xl px-3.5 py-2 text-xs leading-relaxed text-[var(--cp-text-secondary)]"
                            style={{
                              backgroundColor: 'var(--cp-surface)',
                              border: '1px solid var(--cp-border)',
                            }}
                          >
                            {rule.reply_text}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Sandbox Comment Tester */}
            <div className="cp-card overflow-hidden rounded-2xl">
              <div
                className="flex items-center justify-between px-5 py-4"
                style={{
                  backgroundColor: 'var(--cp-indigo-soft)',
                  borderBottom: '1px solid var(--cp-indigo-soft-border)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-xs"
                    style={{ backgroundColor: 'var(--cp-indigo)' }}
                  >
                    <FlaskConical className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="cp-heading text-[15px]">Test Auto-Reply · សាកល្បងឆ្លើយ</h3>
                    <p className="text-xs text-[var(--cp-indigo-soft-text)]">
                      Try any customer comment for {selectedPageName}
                    </p>
                  </div>
                </div>
                <span className="cp-badge-indigo hidden rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:inline-flex">
                  Preview Sandbox
                </span>
              </div>

              <div className="p-5">
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <input
                    value={testCommentText}
                    onChange={(e) => setTestCommentText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void runSandboxSimulation();
                      }
                    }}
                    className="cp-input"
                    placeholder="សរសេរ Comment សាកល្បង (ឧ. បង តម្លៃប៉ុន្មាន?)…"
                  />
                  <button
                    type="button"
                    disabled={simulating || !pageId || !testCommentText.trim()}
                    onClick={runSandboxSimulation}
                    className="cp-btn-indigo min-h-[44px] shrink-0 cursor-pointer px-5 py-2 text-sm"
                  >
                    {simulating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Testing…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        <span>Simulate</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Live Facebook Comment Preview */}
                <div className="cp-surface-subtle mt-4 rounded-2xl p-4">
                  <div className="mb-3 flex items-center justify-between text-[11px] font-medium text-[var(--cp-text-muted)]">
                    <span>Live Facebook Comment Preview</span>
                    <span>{selectedPageName}</span>
                  </div>

                  <div className="flex items-start gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-[var(--cp-text-secondary)]"
                      style={{ backgroundColor: 'var(--cp-surface-subtle)' }}
                    >
                      C
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="inline-block max-w-full rounded-2xl px-3.5 py-2 text-sm text-[var(--cp-text)]"
                        style={{
                          backgroundColor: 'var(--cp-surface-subtle)',
                          border: '1px solid var(--cp-border)',
                        }}
                      >
                        <div className="text-xs font-semibold text-[var(--cp-text)]">
                          អតិថិជន · Sample Customer
                        </div>
                        <div className="mt-0.5 break-words text-[13px] text-[var(--cp-text-secondary)]">
                          {testCommentText || 'Your simulated Facebook comment will appear here…'}
                        </div>
                      </div>
                      <div className="mt-1 flex items-center gap-3 pl-2 text-[11px] font-semibold text-[var(--cp-text-muted)]">
                        <span>Like</span>
                        <span>Reply</span>
                        <span className="font-normal">Just now</span>
                      </div>

                      {simulation && (
                        <div key={simulation.id} className="cp-animate-in mt-3">
                          {simulation.replied ? (
                            <div
                              className="flex items-start gap-2.5 pl-3"
                              style={{ borderLeft: '2px solid var(--cp-indigo-soft-border)' }}
                            >
                              <div
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                                style={{ backgroundColor: 'var(--cp-primary)' }}
                              >
                                {simulation.pageName.slice(0, 1).toUpperCase()}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div
                                  className="inline-block max-w-full rounded-2xl px-3.5 py-2 text-sm"
                                  style={{
                                    backgroundColor: 'var(--cp-surface)',
                                    border: '1px solid var(--cp-indigo-soft-border)',
                                  }}
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-semibold text-[var(--cp-text)]">
                                      {simulation.pageName}
                                    </span>
                                    <span className="cp-badge-blue rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                                      Author
                                    </span>
                                    <span className="cp-badge-indigo rounded-full px-1.5 py-0.5 text-[10px] font-semibold">
                                      {simulation.ruleName}
                                    </span>
                                  </div>
                                  <div className="mt-1 break-words text-[13px] text-[var(--cp-text-secondary)]">
                                    {simulation.replyText}
                                  </div>
                                </div>
                                <div className="mt-1.5 flex items-center gap-1.5 pl-1 text-[11px] text-[var(--cp-emerald-text)]">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>
                                    Matched! Live reply delay:{' '}
                                    {simulation.delayMs
                                      ? `${(simulation.delayMs / 1000).toFixed(1)}s`
                                      : '5–15s'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="cp-badge-amber flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs">
                              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                              <div>
                                <div className="font-semibold">No Auto-Reply Triggered</div>
                                <div className="mt-0.5 opacity-90">
                                  {formatReasonLabel(simulation.reason)}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Comment Inbox */
        <div className="cp-card rounded-2xl p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="cp-heading text-[15px]">Comment Inbox · ប្រអប់ Comment</h2>
              <p className="text-xs text-[var(--cp-text-muted)]">
                Review customer comments that didn&apos;t match an automatic rule
              </p>
            </div>
            <div className="cp-segmented">
              <button
                type="button"
                data-active={inboxFilter === 'unmatched'}
                onClick={() => setInboxFilter('unmatched')}
                className="cp-segmented-item min-h-[38px] cursor-pointer"
              >
                Unmatched Only
              </button>
              <button
                type="button"
                data-active={inboxFilter === 'all'}
                onClick={() => setInboxFilter('all')}
                className="cp-segmented-item min-h-[38px] cursor-pointer"
              >
                All Comments
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--cp-border)]">
            {comments.length === 0 ? (
              <div className="py-12 text-center">
                <div
                  className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--cp-text-muted)]"
                  style={{ backgroundColor: 'var(--cp-surface-subtle)' }}
                >
                  <Inbox className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-medium text-[var(--cp-text-secondary)]">
                  No comments in this inbox filter.
                </p>
              </div>
            ) : (
              comments.map((cmt) => (
                <div
                  key={cmt.id}
                  className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[var(--cp-text)]">
                        {pageNameMap.get(cmt.page_id) ?? cmt.page_id}
                      </span>
                      <span className="cp-badge-neutral rounded-md px-2 py-0.5 text-[11px]">
                        Customer #{cmt.author_hash.slice(0, 6)}
                      </span>
                      <span className="text-[var(--cp-text-muted)]">
                        {formatPhnomPenhDateTime(cmt.received_at)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[var(--cp-text)]">{cmt.message}</p>
                  </div>
                  <div className="shrink-0">
                    {cmt.replied_at ? (
                      <span className="cp-badge-emerald inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Auto-Replied
                      </span>
                    ) : (
                      <span className="cp-badge-amber inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        Needs Reply
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
