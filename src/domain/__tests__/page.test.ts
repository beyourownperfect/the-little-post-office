import { describe, expect, it } from 'vitest';
import {
  MAX_ORIGINAL_BYTES,
  MAX_PAGES_PER_LETTER,
  detectImageMimeFromBytes,
  movePageByDelta,
  reorderArray,
  validateImageFileMetadata,
} from '../page';

describe('validateImageFileMetadata', () => {
  it('accepts valid JPEG, PNG, and WebP files', () => {
    expect(validateImageFileMetadata({ name: 'p1.jpg', type: 'image/jpeg', size: 1024 }).ok).toBe(true);
    expect(validateImageFileMetadata({ name: 'p2.png', type: 'image/png', size: 2048 }).ok).toBe(true);
    expect(validateImageFileMetadata({ name: 'p3.webp', type: 'image/webp', size: 4096 }).ok).toBe(true);
  });

  it('rejects SVG uploads by MIME type or extension', () => {
    const byMime = validateImageFileMetadata({ name: 'x.jpg', type: 'image/svg+xml', size: 512 });
    expect(byMime.ok).toBe(false);
    expect(byMime.code).toBe('svg_rejected');

    const byExt = validateImageFileMetadata({ name: 'attack.svg', type: '', size: 512 });
    expect(byExt.ok).toBe(false);
    expect(byExt.code).toBe('svg_rejected');
  });

  it('provides actionable guidance for HEIC/HEIF files', () => {
    const res = validateImageFileMetadata({ name: 'IMG_1234.HEIC', type: 'image/heic', size: 100000 });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('heic_unsupported');
    expect(res.message).toMatch(/Most Compatible|JPEG/i);
  });

  it('rejects empty, oversized, unsupported, and excess pages', () => {
    expect(validateImageFileMetadata({ name: 'a.jpg', type: 'image/jpeg', size: 0 }).code).toBe('empty_file');
    expect(
      validateImageFileMetadata({ name: 'huge.jpg', type: 'image/jpeg', size: MAX_ORIGINAL_BYTES + 1 }).code,
    ).toBe('too_large');
    expect(validateImageFileMetadata({ name: 'doc.pdf', type: 'application/pdf', size: 1000 }).code).toBe(
      'unsupported_type',
    );
    expect(
      validateImageFileMetadata({ name: 'extra.jpg', type: 'image/jpeg', size: 1000 }, MAX_PAGES_PER_LETTER).code,
    ).toBe('too_many_pages');
  });
});

describe('detectImageMimeFromBytes', () => {
  it('identifies JPEG, PNG, and WebP magic headers', () => {
    expect(detectImageMimeFromBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(
      'image/jpeg',
    );
    expect(
      detectImageMimeFromBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])),
    ).toBe('image/png');
    expect(
      detectImageMimeFromBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe('image/webp');
  });

  it('rejects disguised SVG/HTML text bytes', () => {
    const svgText = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">');
    expect(detectImageMimeFromBytes(svgText)).toBeNull();
  });
});

describe('page reordering helpers', () => {
  it('reorders arrays cleanly without mutating the source', () => {
    const source = ['a', 'b', 'c', 'd'];
    expect(reorderArray(source, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(movePageByDelta(source, 2, -1)).toEqual(['a', 'c', 'b', 'd']);
    expect(movePageByDelta(source, 0, -1)).toEqual(source);
    expect(source).toEqual(['a', 'b', 'c', 'd']);
  });
});
