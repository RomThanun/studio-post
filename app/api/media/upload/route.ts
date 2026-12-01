import { NextRequest, NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/lib/security/auth';
import { getClientIp } from '@/lib/security/middleware';
import {
  detectAndValidateMediaFile,
  MAX_VIDEO_BYTES,
  uploadValidatedMedia,
} from '@/backend/services/storage';
import { createMediaItem } from '@/backend/db/repository';
import { recordAuditLog } from '@/backend/services/audit';

export const runtime = 'nodejs';

/**
 * POST /api/media/upload
 * Validates MIME type AND magic bytes (JPG, PNG, WEBP, MP4, MOV), enforces strict size limits,
 * generates path-traversal-proof random filenames, stores in Supabase Storage / R2, and records `media_items`.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  const auth = await requireAuthenticatedUser();
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Expected multipart/form-data request.' }, { status: 400 });
  }

  const fileEntry = formData.get('file');
  if (!fileEntry || !(fileEntry instanceof File)) {
    return NextResponse.json({ error: 'Missing "file" upload field.' }, { status: 400 });
  }

  if (fileEntry.size === 0) {
    return NextResponse.json({ error: 'Uploaded file cannot be empty.' }, { status: 400 });
  }

  if (fileEntry.size > MAX_VIDEO_BYTES) {
    return NextResponse.json(
      { error: `File exceeds hard maximum size of ${MAX_VIDEO_BYTES / (1024 * 1024)} MB.` },
      { status: 413 }
    );
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const validation = detectAndValidateMediaFile(buffer, fileEntry.type);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  try {
    const uploaded = await uploadValidatedMedia({
      userId: auth.session.sub,
      buffer,
      validated: validation.file,
    });

    const item = await createMediaItem({
      user_id: auth.session.sub,
      type: validation.file.mediaType,
      url: uploaded.url,
      thumb_url: uploaded.thumbUrl,
      filename: uploaded.filename,
      mime_type: validation.file.mimeType,
      size_bytes: validation.file.sizeBytes,
      storage_path: uploaded.storagePath,
    });

    await recordAuditLog({
      userId: auth.session.sub,
      action: 'media.uploaded',
      objectRef: item.id,
      ipAddress: getClientIp(req),
      metadata: {
        media_type: item.type,
        mime_type: item.mime_type,
        size_bytes: item.size_bytes,
      },
    });

    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Media upload failed.';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
