import { z } from 'zod';
import type { ProcessingConfig } from './processing';

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_ORIGINAL_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_PAGES_PER_LETTER = 20;
export const MAX_PHOTOS_PER_LETTER = 6;
export const MAX_IMAGE_DIMENSION = 10000;
export const MAX_PROCESSED_LONG_EDGE = 2200;

export const PAGE_KINDS = ['letter_page', 'photo'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export const ImageMetadataSchema = z.object({
  originalWidth: z.number().int().positive(),
  originalHeight: z.number().int().positive(),
  processedWidth: z.number().int().positive(),
  processedHeight: z.number().int().positive(),
  mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
  originalBytes: z.number().int().nonnegative(),
  processedBytes: z.number().int().nonnegative(),
});

export type ImageMetadata = z.infer<typeof ImageMetadataSchema>;

export interface LetterPageRecord {
  id: string;
  letterId: string;
  pageOrder: number;
  kind?: PageKind;
  caption?: string | null;
  photoDate?: string | null;
  originalUrl: string;
  processedUrl: string;
  originalPath: string;
  processedPath: string;
  processingConfig: ProcessingConfig;
  imageMetadata: ImageMetadata;
  createdAt: string;
  updatedAt: string;
}

export type FileValidationErrorCode =
  | 'heic_unsupported'
  | 'svg_rejected'
  | 'unsupported_type'
  | 'too_large'
  | 'empty_file'
  | 'invalid_signature'
  | 'too_many_pages';

export interface FileValidationResult {
  ok: boolean;
  code?: FileValidationErrorCode;
  message?: string;
}

const HEIC_EXTENSIONS = ['.heic', '.heif'];
const SVG_EXTENSIONS = ['.svg', '.svgz'];

function hasExtension(name: string, extensions: string[]): boolean {
  const lower = name.toLowerCase();
  return extensions.some((ext) => lower.endsWith(ext));
}

export function validateImageFileMetadata(
  file: Pick<File, 'name' | 'type' | 'size'>,
  currentPageCount = 0,
): FileValidationResult {
  if (currentPageCount >= MAX_PAGES_PER_LETTER) {
    return {
      ok: false,
      code: 'too_many_pages',
      message: `A letter can contain up to ${MAX_PAGES_PER_LETTER} pages.`,
    };
  }

  if (file.size === 0) {
    return {
      ok: false,
      code: 'empty_file',
      message: `"${file.name}" appears to be empty.`,
    };
  }

  if (
    file.type === 'image/svg+xml' ||
    hasExtension(file.name, SVG_EXTENSIONS)
  ) {
    return {
      ok: false,
      code: 'svg_rejected',
      message: 'SVG files are not allowed. Please upload a JPEG, PNG, or WebP photograph.',
    };
  }

  if (
    file.type === 'image/heic' ||
    file.type === 'image/heif' ||
    hasExtension(file.name, HEIC_EXTENSIONS)
  ) {
    return {
      ok: false,
      code: 'heic_unsupported',
      message:
        'HEIC/HEIF photos are not supported in this browser. On iPhone, set Camera → Formats → Most Compatible, or share the photo as JPEG.',
    };
  }

  const allowedByMime = (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(file.type);
  const allowedByExt = hasExtension(file.name, ['.jpg', '.jpeg', '.png', '.webp']);

  if (!allowedByMime && !(file.type === '' && allowedByExt)) {
    return {
      ok: false,
      code: 'unsupported_type',
      message: `"${file.name}" is not a supported format. Please use JPEG, PNG, or WebP.`,
    };
  }

  if (file.size > MAX_ORIGINAL_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      code: 'too_large',
      message: `"${file.name}" is ${mb} MB. Please use photos smaller than 15 MB.`,
    };
  }

  return { ok: true };
}

/**
 * Verifies real file magic bytes so spoofed MIME types or disguised SVGs are rejected.
 */
export function detectImageMimeFromBytes(bytes: Uint8Array): AllowedImageMimeType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export async function validateImageFileBytes(file: File): Promise<FileValidationResult & { mimeType?: AllowedImageMimeType }> {
  const headerSlice = file.slice(0, 16);
  const buffer = await headerSlice.arrayBuffer();
  const detected = detectImageMimeFromBytes(new Uint8Array(buffer));
  if (!detected) {
    return {
      ok: false,
      code: 'invalid_signature',
      message: `"${file.name}" could not be verified as a valid JPEG, PNG, or WebP image.`,
    };
  }
  return { ok: true, mimeType: detected };
}

export function reorderArray<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return [...items];
  next.splice(toIndex, 0, moved);
  return next;
}

export function movePageByDelta<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  return reorderArray(items, index, index + delta);
}

export function extensionForMime(mime: AllowedImageMimeType): string {
  switch (mime) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
  }
}
