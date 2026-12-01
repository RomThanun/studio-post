import { NextRequest, NextResponse } from 'next/server';
import { generateSecureToken, verifyMetaSignedRequest } from '@/lib/security/crypto';
import { getServerEnv } from '@/lib/security/env';
import { getClientIp } from '@/lib/security/middleware';
import { executeMetaDataDeletion, getDataDeletionStatus } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * GET /api/meta/data-deletion?code=<confirmation_code>
 * Public confirmation status lookup for the /data-deletion compliance page.
 */
export async function GET(req: NextRequest): Promise<NextResponse> {
  const code = new URL(req.url).searchParams.get('code')?.trim() ?? '';
  if (!code || !/^[a-zA-Z0-9_-]{8,64}$/.test(code)) {
    return NextResponse.json({ error: 'Invalid confirmation code format.' }, { status: 400 });
  }

  const record = await getDataDeletionStatus(code);
  if (!record) {
    return NextResponse.json({ found: false, confirmation_code: code }, { status: 404 });
  }

  return NextResponse.json({
    found: true,
    confirmation_code: record.confirmation_code,
    status: record.status,
    requested_at: record.requested_at,
    completed_at: record.completed_at,
  });
}

/**
 * POST /api/meta/data-deletion
 * Meta App Review Data Deletion Callback endpoint.
 * 1. Parses `signed_request` (supports application/x-www-form-urlencoded, multipart/form-data, or JSON).
 * 2. Verifies HMAC-SHA256 signature with META_APP_SECRET via `crypto.timingSafeEqual`.
 * 3. Deletes user's stored Meta tokens, pages, posts, media records, and Telegram links.
 * 4. Returns Meta's required JSON: `{ url, confirmation_code }`.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const contentType = req.headers.get('content-type') ?? '';
  let signedRequest = '';

  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const params = new URLSearchParams(await req.text());
      signedRequest = params.get('signed_request') ?? '';
    } else if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const val = form.get('signed_request');
      signedRequest = typeof val === 'string' ? val : '';
    } else {
      const json = (await req.json()) as { signed_request?: string };
      signedRequest = json.signed_request ?? '';
    }
  } catch {
    return NextResponse.json({ error: 'Unable to parse signed_request body.' }, { status: 400 });
  }

  const verified = verifyMetaSignedRequest<{ user_id?: string; issued_at?: number }>(signedRequest);
  if (!verified || !verified.user_id) {
    return NextResponse.json(
      { error: 'Invalid Meta signed_request signature.' },
      { status: 401 }
    );
  }

  const confirmationCode = `del_${generateSecureToken(12)}`;
  const { deletedUsers } = await executeMetaDataDeletion(verified.user_id, confirmationCode);

  await recordAuditLog({
    userId: null,
    action: 'meta.data_deletion_completed',
    objectRef: confirmationCode,
    ipAddress: getClientIp(req),
    metadata: { deleted_accounts: deletedUsers },
  });

  const env = getServerEnv();
  return NextResponse.json({
    url: `${env.appUrl}/data-deletion?code=${encodeURIComponent(confirmationCode)}`,
    confirmation_code: confirmationCode,
  });
}
