import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp, validateJsonBody } from '@/lib/security/middleware';
import { createLiveVideoSchema } from '@/lib/security/validation';
import { decryptToken } from '@/lib/security/crypto';
import { getPageForUser, updatePageStatus } from '@/backend/db/repository';
import {
  createFacebookLiveVideo,
  isMetaConfigured,
  MetaGraphError,
} from '@/backend/services/meta-graph';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/live/create
 * Creates a real Facebook Live Video session via `POST /{page-id}/live_videos`
 * and returns the official RTMPS stream_url and stream_key for OBS / encoders.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  const parsed = await validateJsonBody(req, createLiveVideoSchema);
  if (!parsed.ok) return parsed.response;

  const page = await getPageForUser(auth.session.sub, parsed.data.pageId);
  if (!page) {
    return NextResponse.json(
      { error: 'រកមិនឃើញ Page ឬគ្មានសិទ្ធិប្រើប្រាស់ · Page not found or access denied.' },
      { status: 404 }
    );
  }

  if (!isMetaConfigured()) {
    return NextResponse.json(
      {
        error:
          'Meta App មិនទាន់បានកំណត់នៅឡើយទេ។ សូមបញ្ចូល META_APP_ID និង META_APP_SECRET ក្នុង .env.local ដើម្បីបង្កើត Live Stream ពិតលើ Facebook។',
        code: 'META_NOT_CONFIGURED',
      },
      { status: 400 }
    );
  }

  if (
    page.status !== 'connected' ||
    !page.page_token_enc ||
    !page.token_iv ||
    !page.token_tag
  ) {
    return NextResponse.json(
      {
        error:
          'Page នេះមិនមាន Token ត្រឹមត្រូវទេ។ សូមភ្ជាប់ Page ឡើងវិញជាមុនសិន · Page token is missing or expired.',
      },
      { status: 400 }
    );
  }

  try {
    const pageAccessToken = decryptToken(
      {
        ciphertext: page.page_token_enc,
        iv: page.token_iv,
        tag: page.token_tag,
      },
      { aad: page.id }
    );

    const live = await createFacebookLiveVideo({
      fbPageId: page.page_id,
      pageAccessToken,
      title: parsed.data.title,
      description: parsed.data.description,
    });

    await recordAuditLog({
      userId: auth.session.sub,
      action: 'live.created',
      objectRef: live.id,
      ipAddress: getClientIp(req),
      metadata: {
        page_id: page.id,
        page_name: page.name,
        title: parsed.data.title,
      },
    });

    return NextResponse.json(
      {
        id: live.id,
        streamUrl: live.streamUrl,
        secureStreamUrl: live.secureStreamUrl,
        streamKey: live.streamKey,
        pageName: page.name,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof MetaGraphError) {
      if (err.isAuthError) {
        await updatePageStatus(page.id, err.code === 190 ? 'expired' : 'permission_issue');
      }
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    const message = err instanceof Error ? err.message : 'Failed to create Facebook Live Video.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
