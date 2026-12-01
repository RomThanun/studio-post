import { insertAuditLog } from '@/backend/db/repository';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/services/audit.ts cannot run in browser bundles.');
}

const SENSITIVE_KEY_PATTERN =
  /(token|secret|password|authorization|cookie|signature|key|iv|tag|access_token|page_token)/i;

/**
 * Recursively strips/redacts sensitive fields so raw tokens or secrets
 * can NEVER be persisted into audit_logs.
 */
export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined
): Record<string, unknown> {
  if (!input) return {};
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      clean[key] = '[REDACTED]';
      continue;
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeAuditMetadata(value as Record<string, unknown>);
    } else if (typeof value === 'string' && value.length > 256) {
      clean[key] = `${value.slice(0, 256)}…`;
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export async function recordAuditLog(params: {
  userId: string | null;
  action: string;
  objectRef?: string | null;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await insertAuditLog({
    user_id: params.userId,
    action: params.action,
    object_ref: params.objectRef ?? null,
    ip_address: params.ipAddress ?? null,
    metadata: sanitizeAuditMetadata(params.metadata),
  });
}
