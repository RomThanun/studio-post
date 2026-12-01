/**
 * Step 2: Daily Background Token Health Check Worker
 * Run daily via cron (e.g. `0 2 * * *` -> `npm run worker:tokens`).
 *
 * - Flags user Meta tokens nearing expiration (<= 7 days) as `expiring_soon`
 * - Flags expired/revoked user & Page tokens as `expired` or `permission_issue`
 * - Decrypts tokens strictly in memory only during `/debug_token` verification
 * - Logs status changes to `audit_logs` (NEVER logs raw tokens)
 * - Sends Telegram alert when pages require reconnection
 */

import {
  listAllConnectedPages,
  listAllMetaConnections,
  updateMetaConnectionStatus,
  updatePageStatus,
} from '@/backend/db/repository';
import { decryptToken } from '@/lib/security/crypto';
import {
  debugAccessToken,
  isMetaConfigured,
  REQUIRED_META_SCOPES,
} from '@/backend/services/meta-graph';
import { recordAuditLog } from '@/backend/services/audit';
import { sendTelegramAlert } from '@/backend/services/telegram';

const EXPIRY_WARNING_DAYS = 7;

export interface TokenHealthSummary {
  checkedConnections: number;
  expiringSoonConnections: number;
  expiredConnections: number;
  checkedPages: number;
  flaggedPages: number;
}

export async function runDailyTokenHealthCheck(): Promise<TokenHealthSummary> {
  const summary: TokenHealthSummary = {
    checkedConnections: 0,
    expiringSoonConnections: 0,
    expiredConnections: 0,
    checkedPages: 0,
    flaggedPages: 0,
  };

  const nowMs = Date.now();
  const warnThresholdMs = nowMs + EXPIRY_WARNING_DAYS * 86_400_000;
  const metaLive = isMetaConfigured();

  // 1. Check User Meta OAuth Connections
  const connections = await listAllMetaConnections();
  for (const conn of connections) {
    summary.checkedConnections += 1;
    let nextStatus = conn.status;

    const expiresMs = conn.expires_at ? new Date(conn.expires_at).getTime() : null;
    if (expiresMs !== null && expiresMs <= nowMs) {
      nextStatus = 'expired';
      summary.expiredConnections += 1;
    } else if (expiresMs !== null && expiresMs <= warnThresholdMs) {
      nextStatus = 'expiring_soon';
      summary.expiringSoonConnections += 1;
    }

    // Live check via Meta /debug_token when configured
    if (metaLive && nextStatus !== 'expired') {
      try {
        const tokenPlain = decryptToken(
          {
            ciphertext: conn.access_token_enc,
            iv: conn.token_iv,
            tag: conn.token_tag,
          },
          { aad: conn.user_id }
        );
        if (!tokenPlain.startsWith('demo_')) {
          const debug = await debugAccessToken(tokenPlain);
          if (!debug.is_valid) {
            nextStatus = 'revoked';
            summary.expiredConnections += 1;
          } else if (debug.expires_at && debug.expires_at * 1000 <= warnThresholdMs) {
            nextStatus = 'expiring_soon';
            summary.expiringSoonConnections += 1;
          }
        }
      } catch {
        nextStatus = 'expired';
        summary.expiredConnections += 1;
      }
    }

    if (nextStatus !== conn.status) {
      await updateMetaConnectionStatus(conn.id, nextStatus);
      await recordAuditLog({
        userId: conn.user_id,
        action: `meta.token.${nextStatus}`,
        objectRef: conn.id,
        metadata: { previous_status: conn.status, new_status: nextStatus },
      });

      if (nextStatus === 'expiring_soon' || nextStatus === 'expired' || nextStatus === 'revoked') {
        await sendTelegramAlert({
          userId: conn.user_id,
          event: 'post_failed',
          title: 'Facebook Token Attention Required',
          body: `Your Facebook connection status changed to "${nextStatus}". Please open Pages Manager and click Reconnect / Refresh.`,
        });
      }
    }
  }

  // 2. Check Connected Page Tokens & Required Permissions
  const pages = await listAllConnectedPages();
  for (const page of pages) {
    summary.checkedPages += 1;

    if (!page.page_token_enc || !page.token_iv || !page.token_tag) {
      if (page.status !== 'expired') {
        await updatePageStatus(page.id, 'expired');
        summary.flaggedPages += 1;
      }
      continue;
    }

    try {
      const pageToken = decryptToken(
        {
          ciphertext: page.page_token_enc,
          iv: page.token_iv,
          tag: page.token_tag,
        },
        { aad: page.id }
      );

      if (metaLive && !pageToken.startsWith('demo_')) {
        const debug = await debugAccessToken(pageToken);
        if (!debug.is_valid) {
          await updatePageStatus(page.id, 'expired');
          summary.flaggedPages += 1;
          await recordAuditLog({
            userId: page.user_id,
            action: 'page.token_expired',
            objectRef: page.id,
            metadata: { page_name: page.name },
          });
        } else if (debug.scopes) {
          const missing = REQUIRED_META_SCOPES.filter((s) => !debug.scopes!.includes(s));
          if (missing.length > 0 && page.status !== 'permission_issue') {
            await updatePageStatus(page.id, 'permission_issue');
            summary.flaggedPages += 1;
            await recordAuditLog({
              userId: page.user_id,
              action: 'page.permission_issue',
              objectRef: page.id,
              metadata: { page_name: page.name, missing_scopes: missing },
            });
          }
        }
      }
    } catch {
      await updatePageStatus(page.id, 'expired');
      summary.flaggedPages += 1;
    }
  }

  return summary;
}

if (require.main === module) {
  runDailyTokenHealthCheck()
    .then((summary) => {
      console.log('[token-health-check] completed:', JSON.stringify(summary));
      process.exit(0);
    })
    .catch((err) => {
      console.error('[token-health-check] failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
