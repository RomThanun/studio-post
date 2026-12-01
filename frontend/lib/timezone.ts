/**
 * Timezone utilities for Asia/Phnom_Penh (UTC+7, Cambodia — no DST).
 * Composer UI always defaults to Asia/Phnom_Penh (UTC+7) and converts
 * strictly to UTC ISO-8601 before storing in PostgreSQL.
 */

export const DEFAULT_TIMEZONE = 'Asia/Phnom_Penh';
export const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Converts a local `YYYY-MM-DDTHH:mm` input string interpreted in Asia/Phnom_Penh (UTC+7)
 * into a UTC ISO-8601 string (`YYYY-MM-DDTHH:mm:ss.000Z`).
 */
export function phnomPenhInputToUtcIso(localDateTime: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    localDateTime.trim()
  );
  if (!match) {
    throw new Error('Invalid date-time format. Expected YYYY-MM-DDTHH:mm');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - PHNOM_PENH_OFFSET_MS;
  return new Date(utcMs).toISOString();
}

/**
 * Converts a UTC ISO-8601 string into an `YYYY-MM-DDTHH:mm` string in Asia/Phnom_Penh (UTC+7)
 * suitable for `<input type="datetime-local" />`.
 */
export function utcIsoToPhnomPenhInput(utcIso: string): string {
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return '';
  const shifted = new Date(dt.getTime() + PHNOM_PENH_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}`;
}

/**
 * Formats a UTC ISO timestamp cleanly in Asia/Phnom_Penh (UTC+7) for display.
 */
export function formatPhnomPenhDateTime(utcIso: string | null | undefined): string {
  if (!utcIso) return '—';
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: DEFAULT_TIMEZONE,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt) + ' (UTC+7)';
}

/**
 * Returns YYYY-MM-DD in Asia/Phnom_Penh (UTC+7) for grouping posts on a calendar day.
 */
export function utcIsoToPhnomPenhDateKey(utcIso: string): string {
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return '';
  const shifted = new Date(dt.getTime() + PHNOM_PENH_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Default composer schedule time: 1 hour from now in Asia/Phnom_Penh (UTC+7).
 */
export function defaultNextHourPhnomPenhInput(): string {
  const oneHourLater = new Date(Date.now() + 60 * 60 * 1000);
  return utcIsoToPhnomPenhInput(oneHourLater.toISOString());
}
