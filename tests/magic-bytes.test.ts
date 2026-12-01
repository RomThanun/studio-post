import { describe, expect, it } from 'vitest';
import {
  buildSanitizedStorageKey,
  detectAndValidateMediaFile,
  MAX_IMAGE_BYTES,
} from '@/backend/services/storage';

describe('backend/services/storage — Magic Bytes & Path Traversal Prevention', () => {
  it('accepts valid JPG, PNG, WEBP, MP4, and MOV magic bytes', () => {
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    expect(detectAndValidateMediaFile(jpg, 'image/jpeg').ok).toBe(true);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    expect(detectAndValidateMediaFile(png, 'image/png').ok).toBe(true);

    const webp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary');
    expect(detectAndValidateMediaFile(webp, 'image/webp').ok).toBe(true);

    const mp4 = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(detectAndValidateMediaFile(mp4, 'video/mp4').ok).toBe(true);

    const mov = Buffer.from([0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]);
    expect(detectAndValidateMediaFile(mov, 'video/quicktime').ok).toBe(true);
  });

  it('rejects HTML/JS payloads spoofed as image/jpeg', () => {
    const spoofed = Buffer.from('<html><script>alert(1)</script></html>', 'utf8');
    const result = detectAndValidateMediaFile(spoofed, 'image/jpeg');
    expect(result.ok).toBe(false);
  });

  it('rejects MIME mismatch (PNG magic bytes declared as video/mp4)', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const result = detectAndValidateMediaFile(png, 'video/mp4');
    expect(result.ok).toBe(false);
  });

  it('enforces strict image size cap', () => {
    const hugeJpg = Buffer.alloc(MAX_IMAGE_BYTES + 10);
    hugeJpg[0] = 0xff;
    hugeJpg[1] = 0xd8;
    hugeJpg[2] = 0xff;
    const result = detectAndValidateMediaFile(hugeJpg, 'image/jpeg');
    expect(result.ok).toBe(false);
  });

  it('generates sanitized random UUID storage keys immune to path traversal', () => {
    const key = buildSanitizedStorageKey('../../etc/passwd', 'jpg');
    expect(key.storagePath).not.toContain('..');
    expect(key.filename).toMatch(/^[0-9a-f-]{36}\.jpg$/);
  });
});
