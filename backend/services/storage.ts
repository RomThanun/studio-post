import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getSupabaseAdminClient } from '@/backend/db/supabase';
import { getServerEnv } from '@/lib/security/env';
import type { MediaType } from '@/backend/db/types';

if (typeof window !== 'undefined') {
  throw new Error('SECURITY VIOLATION: backend/services/storage.ts cannot run in browser bundles.');
}

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

export interface ValidatedMediaFile {
  mediaType: MediaType;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4' | 'video/quicktime';
  extension: 'jpg' | 'png' | 'webp' | 'mp4' | 'mov';
  sizeBytes: number;
}

const ALLOWED_MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4A ',
  'MSNV',
  'dash',
  '3gp4',
  '3gp5',
]);

/**
 * Validates file signature (magic bytes), declared MIME type, and strict size caps.
 * Only permits JPG, PNG, WEBP, MP4, MOV. Never trusts client filename or MIME alone.
 */
export function detectAndValidateMediaFile(
  buffer: Buffer,
  declaredMime: string
): { ok: true; file: ValidatedMediaFile } | { ok: false; error: string } {
  if (!buffer || buffer.length < 12) {
    return { ok: false, error: 'File is empty or too small to be a valid media file.' };
  }

  const normalizedMime = declaredMime.toLowerCase().trim();

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    if (normalizedMime && !['image/jpeg', 'image/jpg'].includes(normalizedMime)) {
      return { ok: false, error: 'Declared MIME type does not match JPEG magic bytes.' };
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      return { ok: false, error: `Image exceeds strict limit of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.` };
    }
    return {
      ok: true,
      file: { mediaType: 'image', mimeType: 'image/jpeg', extension: 'jpg', sizeBytes: buffer.length },
    };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    if (normalizedMime && normalizedMime !== 'image/png') {
      return { ok: false, error: 'Declared MIME type does not match PNG magic bytes.' };
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      return { ok: false, error: `Image exceeds strict limit of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.` };
    }
    return {
      ok: true,
      file: { mediaType: 'image', mimeType: 'image/png', extension: 'png', sizeBytes: buffer.length },
    };
  }

  // 3. WEBP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    if (normalizedMime && normalizedMime !== 'image/webp') {
      return { ok: false, error: 'Declared MIME type does not match WEBP magic bytes.' };
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
      return { ok: false, error: `Image exceeds strict limit of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.` };
    }
    return {
      ok: true,
      file: { mediaType: 'image', mimeType: 'image/webp', extension: 'webp', sizeBytes: buffer.length },
    };
  }

  // 4. ISO Base Media Container (MP4 / QuickTime MOV): bytes 4..8 === "ftyp"
  const boxType = buffer.subarray(4, 8).toString('ascii');
  if (boxType === 'ftyp') {
    const majorBrand = buffer.subarray(8, 12).toString('ascii');

    if (majorBrand === 'qt  ') {
      if (normalizedMime && normalizedMime !== 'video/quicktime') {
        return { ok: false, error: 'Declared MIME type does not match MOV magic bytes.' };
      }
      if (buffer.length > MAX_VIDEO_BYTES) {
        return { ok: false, error: `Video exceeds strict limit of ${MAX_VIDEO_BYTES / (1024 * 1024)} MB.` };
      }
      return {
        ok: true,
        file: {
          mediaType: 'video',
          mimeType: 'video/quicktime',
          extension: 'mov',
          sizeBytes: buffer.length,
        },
      };
    }

    if (ALLOWED_MP4_BRANDS.has(majorBrand)) {
      if (normalizedMime && !['video/mp4', 'video/quicktime'].includes(normalizedMime)) {
        return { ok: false, error: 'Declared MIME type does not match MP4 magic bytes.' };
      }
      if (buffer.length > MAX_VIDEO_BYTES) {
        return { ok: false, error: `Video exceeds strict limit of ${MAX_VIDEO_BYTES / (1024 * 1024)} MB.` };
      }
      return {
        ok: true,
        file: { mediaType: 'video', mimeType: 'video/mp4', extension: 'mp4', sizeBytes: buffer.length },
      };
    }
  }

  // Legacy QuickTime MOV containers starting with wide/moov/mdat/free
  if (['moov', 'mdat', 'wide', 'free'].includes(boxType)) {
    if (normalizedMime && normalizedMime !== 'video/quicktime') {
      return { ok: false, error: 'Declared MIME type does not match QuickTime MOV signature.' };
    }
    if (buffer.length > MAX_VIDEO_BYTES) {
      return { ok: false, error: `Video exceeds strict limit of ${MAX_VIDEO_BYTES / (1024 * 1024)} MB.` };
    }
    return {
      ok: true,
      file: {
        mediaType: 'video',
        mimeType: 'video/quicktime',
        extension: 'mov',
        sizeBytes: buffer.length,
      },
    };
  }

  return {
    ok: false,
    error: 'Unsupported or invalid file format. Allowed magic-byte verified types: JPG, PNG, WEBP, MP4, MOV.',
  };
}

/**
 * Generates a completely random, path-traversal-proof storage path and filename.
 * Never incorporates untrusted user filenames.
 */
export function buildSanitizedStorageKey(
  userId: string,
  extension: ValidatedMediaFile['extension']
): { filename: string; storagePath: string } {
  const safeUser = userId.replace(/[^a-zA-Z0-9-]/g, '');
  const now = new Date();
  const ym = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const filename = `${crypto.randomUUID()}.${extension}`;
  return {
    filename,
    storagePath: `${safeUser}/${ym}/${filename}`,
  };
}

/**
 * Minimal AWS Signature Version 4 PUT upload for Cloudflare R2 / S3-compatible buckets.
 */
async function uploadToR2SigV4(params: {
  storagePath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ url: string }> {
  const env = getServerEnv();
  if (!env.r2Endpoint || !env.r2AccessKeyId || !env.r2SecretAccessKey || !env.r2Bucket) {
    throw new Error('R2 storage is selected but R2 credentials are incomplete.');
  }

  const endpointUrl = new URL(env.r2Endpoint);
  const host = endpointUrl.host;
  const canonicalUri = `/${encodeURIComponent(env.r2Bucket)}/${params.storagePath
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';

  const payloadHash = crypto.createHash('sha256').update(params.buffer).digest('hex');
  const canonicalHeaders =
    `content-type:${params.contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');

  const hmac = (key: Buffer | string, data: string) =>
    crypto.createHmac('sha256', key).update(data).digest();

  const kDate = hmac(`AWS4${env.r2SecretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${env.r2AccessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const uploadUrl = `${endpointUrl.origin}${canonicalUri}`;
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': params.contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(params.buffer),
  });

  if (!res.ok) {
    throw new Error(`R2 upload failed with HTTP ${res.status}`);
  }

  const publicBase = (env.r2PublicBaseUrl || `${endpointUrl.origin}/${env.r2Bucket}`).replace(
    /\/+$/,
    ''
  );
  return { url: `${publicBase}/${params.storagePath}` };
}

/**
 * Persists a validated media buffer into Supabase Storage, Cloudflare R2, or local dev storage.
 */
export async function uploadValidatedMedia(params: {
  userId: string;
  buffer: Buffer;
  validated: ValidatedMediaFile;
}): Promise<{ filename: string; storagePath: string; url: string; thumbUrl: string | null }> {
  const env = getServerEnv();
  const { filename, storagePath } = buildSanitizedStorageKey(
    params.userId,
    params.validated.extension
  );

  // 1. Cloudflare R2 / S3-compatible
  if (env.storageProvider === 'r2' && env.r2Endpoint && env.r2AccessKeyId) {
    const { url } = await uploadToR2SigV4({
      storagePath,
      buffer: params.buffer,
      contentType: params.validated.mimeType,
    });
    return {
      filename,
      storagePath,
      url,
      thumbUrl: params.validated.mediaType === 'image' ? url : null,
    };
  }

  // 2. Supabase Storage
  const sb = getSupabaseAdminClient();
  if (sb && env.storageProvider === 'supabase') {
    const { error } = await sb.storage
      .from(env.supabaseStorageBucket)
      .upload(storagePath, params.buffer, {
        contentType: params.validated.mimeType,
        upsert: false,
      });
    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }
    const { data: pub } = sb.storage.from(env.supabaseStorageBucket).getPublicUrl(storagePath);
    return {
      filename,
      storagePath,
      url: pub.publicUrl,
      thumbUrl: params.validated.mediaType === 'image' ? pub.publicUrl : null,
    };
  }

  // 3. Fallback when Supabase Storage / R2 is not configured yet
  const safeBase = path.basename(filename);

  // On Vercel serverless, `process.cwd()` is read-only. For images <= 2 MB, inline data URI
  // works reliably across serverless instances; otherwise store inside writable os.tmpdir().
  if (process.env.VERCEL === '1') {
    if (params.validated.mediaType === 'image' && params.buffer.length <= 2 * 1024 * 1024) {
      const dataUrl = `data:${params.validated.mimeType};base64,${params.buffer.toString('base64')}`;
      return {
        filename: safeBase,
        storagePath: `inline/${safeBase}`,
        url: dataUrl,
        thumbUrl: dataUrl,
      };
    }

    const tmpRoot = path.resolve(os.tmpdir(), 'studiopost-uploads');
    const fullTmpDest = path.resolve(tmpRoot, safeBase);
    if (!fullTmpDest.startsWith(tmpRoot + path.sep)) {
      throw new Error('Blocked unsafe upload destination path.');
    }
    await fs.mkdir(tmpRoot, { recursive: true });
    await fs.writeFile(fullTmpDest, params.buffer);

    const tmpUrl = `/api/media/file/${encodeURIComponent(safeBase)}`;
    return {
      filename: safeBase,
      storagePath: `tmp/${safeBase}`,
      url: tmpUrl,
      thumbUrl: params.validated.mediaType === 'image' ? tmpUrl : null,
    };
  }

  // Local development fallback (stores inside public/uploads safely with basename guard)
  const uploadsRoot = path.resolve(process.cwd(), 'public', 'uploads');
  const fullDest = path.resolve(uploadsRoot, safeBase);
  if (!fullDest.startsWith(uploadsRoot + path.sep)) {
    throw new Error('Blocked unsafe upload destination path.');
  }

  await fs.mkdir(uploadsRoot, { recursive: true });
  await fs.writeFile(fullDest, params.buffer);

  const localUrl = `/api/media/file/${encodeURIComponent(safeBase)}`;
  return {
    filename: safeBase,
    storagePath: `local/${safeBase}`,
    url: localUrl,
    thumbUrl: params.validated.mediaType === 'image' ? localUrl : null,
  };
}
