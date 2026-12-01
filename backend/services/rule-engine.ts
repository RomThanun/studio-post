import crypto from 'node:crypto';
import type { CommentRuleRow } from '@/backend/db/types';

export interface CommentEvaluationInput {
  commentText: string;
  commenterFbId: string;
  pageFbId: string;
  bannedWords: string[];
  rules: CommentRuleRow[];
  alreadyReplied: boolean;
  repliesInLastHour: number;
  maxRepliesPerHour: number;
}

export type CommentEvaluationDecision =
  | {
      shouldReply: true;
      matchedRule: CommentRuleRow;
      delayMs: number;
    }
  | {
      shouldReply: false;
      reason:
        | 'self_comment_loop_guard'
        | 'already_replied'
        | 'banned_word_blocked'
        | 'page_rate_cap_reached'
        | 'empty_comment'
        | 'no_matching_rule';
      matchedBannedWord?: string;
    };

/**
 * Generates an anti-spam random jitter delay between 5,000 ms and 15,000 ms (5–15 seconds).
 */
export function computeAntiSpamDelayMs(): number {
  const minMs = 5_000;
  const maxMs = 15_000;
  return minMs + crypto.randomInt(0, maxMs - minMs + 1);
}

/**
 * Detects whether a comment contains any banned/abusive/spam word (case-insensitive, Unicode/Khmer safe).
 */
export function findBannedWord(text: string, bannedWords: string[]): string | null {
  const normalized = text.normalize('NFC').toLowerCase();
  for (const rawWord of bannedWords) {
    const word = rawWord.trim().normalize('NFC').toLowerCase();
    if (!word) continue;
    if (normalized.includes(word)) {
      return rawWord;
    }
  }
  return null;
}

/**
 * Guard against catastrophic backtracking (ReDoS) in user-defined regex rules.
 */
export function isSafeRegexPattern(pattern: string): boolean {
  if (pattern.length === 0 || pattern.length > 150) return false;
  // Reject classic nested quantifier patterns like (a+)+, (.*)*, ([a-z]+)+
  const nestedQuantifier = /\([^)]*[+*][^)]*\)[+*?{]/;
  if (nestedQuantifier.test(pattern)) return false;
  try {
    new RegExp(pattern, 'iu');
    return true;
  } catch {
    return false;
  }
}

export function doesRuleMatchComment(rule: CommentRuleRow, commentText: string): boolean {
  if (!rule.enabled) return false;

  const trimmed = commentText.trim().normalize('NFC');
  const lowered = trimmed.toLowerCase();
  const keywords = Array.isArray(rule.keywords_json) ? rule.keywords_json : [];

  switch (rule.match_type) {
    case 'any':
      return trimmed.length > 0;

    case 'keyword_exact':
      return keywords.some((kw) => {
        const target = kw.trim().normalize('NFC').toLowerCase();
        return target.length > 0 && lowered === target;
      });

    case 'keyword_contains':
      return keywords.some((kw) => {
        const target = kw.trim().normalize('NFC').toLowerCase();
        return target.length > 0 && lowered.includes(target);
      });

    case 'regex': {
      // Truncate evaluated slice to 1,000 chars for defense-in-depth against ReDoS
      const bounded = trimmed.slice(0, 1_000);
      return keywords.some((pattern) => {
        if (!isSafeRegexPattern(pattern)) return false;
        try {
          return new RegExp(pattern, 'iu').test(bounded);
        } catch {
          return false;
        }
      });
    }

    default:
      return false;
  }
}

/**
 * Pure deterministic decision engine for Auto-Reply comment automation.
 */
export function evaluateCommentForAutoReply(
  input: CommentEvaluationInput
): CommentEvaluationDecision {
  // 1. Prevent infinite loops: NEVER reply to comments authored by the Page itself
  if (input.commenterFbId && input.commenterFbId === input.pageFbId) {
    return { shouldReply: false, reason: 'self_comment_loop_guard' };
  }

  // 2. Anti-spam: Max 1 auto-reply per comment
  if (input.alreadyReplied) {
    return { shouldReply: false, reason: 'already_replied' };
  }

  const trimmed = input.commentText.trim();
  if (!trimmed) {
    return { shouldReply: false, reason: 'empty_comment' };
  }

  // 3. Banned words filter: never reply to spam or abusive comments
  const banned = findBannedWord(trimmed, input.bannedWords);
  if (banned) {
    return {
      shouldReply: false,
      reason: 'banned_word_blocked',
      matchedBannedWord: banned,
    };
  }

  // 4. Anti-spam per-page hourly rate cap
  if (input.repliesInLastHour >= input.maxRepliesPerHour) {
    return { shouldReply: false, reason: 'page_rate_cap_reached' };
  }

  // 5. Evaluate enabled rules in order (specific rules first: exact -> contains -> regex -> any)
  const priority: Record<CommentRuleRow['match_type'], number> = {
    keyword_exact: 1,
    keyword_contains: 2,
    regex: 3,
    any: 4,
  };
  const orderedRules = [...input.rules]
    .filter((r) => r.enabled)
    .sort((a, b) => priority[a.match_type] - priority[b.match_type]);

  for (const rule of orderedRules) {
    if (doesRuleMatchComment(rule, trimmed)) {
      return {
        shouldReply: true,
        matchedRule: rule,
        delayMs: computeAntiSpamDelayMs(),
      };
    }
  }

  return { shouldReply: false, reason: 'no_matching_rule' };
}
