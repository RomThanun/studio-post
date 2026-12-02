import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';

const SAFE_MEDIA_FILENAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|mp4|mov)$/i;

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

/**
 * GET /api/media/file/:filename
 * Serves locally uploaded media files cleanly in both `next dev` and `next start`.
 * Strictly validates UUID filename format to prevent any path traversal.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
): Promise<NextResponse> {
  const { filename } = await context.params;
  const safeBase = path.basename(filename);

  if (!SAFE_MEDIA_FILENAME.test(safeBase)) {
    return NextResponse.json({ error: 'Invalid media filename.' }, { status: 400 });
  }

  const candidateRoots = [
    path.resolve(process.cwd(), 'public', 'uploads'),
    path.resolve(os.tmpdir(), 'studiopost-uploads'),
  ];

  let data: Buffer | null = null;
  for (const root of candidateRoots) {
    const fullPath = path.resolve(root, safeBase);
    if (!fullPath.startsWith(root + path.sep)) {
      return NextResponse.json({ error: 'Invalid file path.' }, { status: 400 });
    }
    try {
      data = await fs.readFile(fullPath);
      break;
    } catch {
      // Try next root
    }
  }

  if (!data) {
    return NextResponse.json({ error: 'Media file not found.' }, { status: 404 });
  }

  const ext = safeBase.split('.').pop()?.toLowerCase() ?? 'jpg';
  const contentType = MIME_BY_EXT[ext] ?? 'application/octet-stream';

  return new NextResponse(new Uint8Array(data), {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
