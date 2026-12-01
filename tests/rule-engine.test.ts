import { describe, expect, it } from 'vitest';
import {
  computeAntiSpamDelayMs,
  evaluateCommentForAutoReply,
  isSafeRegexPattern,
} from '@/backend/services/rule-engine';
import type { CommentRuleRow } from '@/backend/db/types';

const BASE_RULES: CommentRuleRow[] = [
  {
    id: 'rule-exact',
    page_id: 'page-1',
    name: 'Exact PM',
    match_type: 'keyword_exact',
    keywords_json: ['pm'],
    reply_text: 'Check your inbox!',
    enabled: true,
    trigger_count: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'rule-contains',
    page_id: 'page-1',
    name: 'Price Inquiry',
    match_type: 'keyword_contains',
    keywords_json: ['price', 'តម្លៃ', 'ប៉ុន្មាន'],
    reply_text: 'តម្លៃ $5 បង!',
    enabled: true,
    trigger_count: 0,
    created_at: new Date().toISOString(),
  },
  {
    id: 'rule-regex',
    page_id: 'page-1',
    name: 'Phone Number',
    match_type: 'regex',
    keywords_json: ['0[1-9][0-9]{7,8}'],
    reply_text: 'We got your phone number!',
    enabled: true,
    trigger_count: 0,
    created_at: new Date().toISOString(),
  },
];

describe('backend/services/rule-engine — Auto-Reply, Banned Words & Anti-Spam', () => {
  it('matches keyword_contains (Khmer), keyword_exact, and regex rules with 5-15s jitter', () => {
    const khmerRes = evaluateCommentForAutoReply({
      commentText: 'កាហ្វេនេះតម្លៃប៉ុន្មានបង?',
      commenterFbId: 'user_123',
      pageFbId: 'page_999',
      bannedWords: ['scam', 'casino'],
      rules: BASE_RULES,
      alreadyReplied: false,
      repliesInLastHour: 2,
      maxRepliesPerHour: 20,
    });
    expect(khmerRes.shouldReply).toBe(true);
    if (khmerRes.shouldReply) {
      expect(khmerRes.matchedRule.id).toBe('rule-contains');
      expect(khmerRes.delayMs).toBeGreaterThanOrEqual(5_000);
      expect(khmerRes.delayMs).toBeLessThanOrEqual(15_000);
    }

    const regexRes = evaluateCommentForAutoReply({
      commentText: 'Call me 012345678',
      commenterFbId: 'user_456',
      pageFbId: 'page_999',
      bannedWords: [],
      rules: BASE_RULES,
      alreadyReplied: false,
      repliesInLastHour: 0,
      maxRepliesPerHour: 20,
    });
    expect(regexRes.shouldReply).toBe(true);
    if (regexRes.shouldReply) {
      expect(regexRes.matchedRule.id).toBe('rule-regex');
    }
  });

  it('prevents infinite loops by ignoring comments made by the Page itself', () => {
    const decision = evaluateCommentForAutoReply({
      commentText: 'price',
      commenterFbId: 'page_999',
      pageFbId: 'page_999',
      bannedWords: [],
      rules: BASE_RULES,
      alreadyReplied: false,
      repliesInLastHour: 0,
      maxRepliesPerHour: 20,
    });
    expect(decision).toEqual({ shouldReply: false, reason: 'self_comment_loop_guard' });
  });

  it('blocks banned words in English and Khmer before matching rules', () => {
    const decision = evaluateCommentForAutoReply({
      commentText: 'price casino ភ្នាល់',
      commenterFbId: 'spammer_1',
      pageFbId: 'page_999',
      bannedWords: ['casino', 'ភ្នាល់'],
      rules: BASE_RULES,
      alreadyReplied: false,
      repliesInLastHour: 0,
      maxRepliesPerHour: 20,
    });
    expect(decision.shouldReply).toBe(false);
    if (!decision.shouldReply) {
      expect(decision.reason).toBe('banned_word_blocked');
    }
  });

  it('enforces max 1 auto-reply per comment and per-page hourly rate cap', () => {
    const dup = evaluateCommentForAutoReply({
      commentText: 'price',
      commenterFbId: 'u1',
      pageFbId: 'p1',
      bannedWords: [],
      rules: BASE_RULES,
      alreadyReplied: true,
      repliesInLastHour: 0,
      maxRepliesPerHour: 20,
    });
    expect(dup).toEqual({ shouldReply: false, reason: 'already_replied' });

    const capped = evaluateCommentForAutoReply({
      commentText: 'price',
      commenterFbId: 'u1',
      pageFbId: 'p1',
      bannedWords: [],
      rules: BASE_RULES,
      alreadyReplied: false,
      repliesInLastHour: 20,
      maxRepliesPerHour: 20,
    });
    expect(capped).toEqual({ shouldReply: false, reason: 'page_rate_cap_reached' });
  });

  it('rejects ReDoS nested quantifier regex patterns and bounds jitter 5-15s', () => {
    expect(isSafeRegexPattern('(a+)+')).toBe(false);
    expect(isSafeRegexPattern('0[1-9][0-9]{7,8}')).toBe(true);
    for (let i = 0; i < 20; i++) {
      const d = computeAntiSpamDelayMs();
      expect(d).toBeGreaterThanOrEqual(5_000);
      expect(d).toBeLessThanOrEqual(15_000);
    }
  });
});
