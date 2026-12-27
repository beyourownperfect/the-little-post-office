import { validateImageFileBytes, validateImageFileMetadata, type PageKind } from '../domain/page';
import { createDefaultProcessingConfig, createOriginalProcessingConfig } from '../domain/processing';
import { processOriginalBlob } from './imagePipeline';
import type { ReplacePageInput } from './letterRepository';

export type PreparedImage = Omit<ReplacePageInput, 'letterId' | 'pageId'>;

/**
 * Checks a chosen file and gets it ready to store: the untouched original, and a cleaned copy with
 * the location data removed. Throws an error whose message can be shown as it is.
 */
export async function prepareImage(file: File, kind: PageKind): Promise<PreparedImage> {
  const metaCheck = validateImageFileMetadata(file, 0);
  if (!metaCheck.ok) throw new Error(metaCheck.message ?? `Could not add "${file.name}".`);
  const byteCheck = await validateImageFileBytes(file);
  if (!byteCheck.ok || !byteCheck.mimeType) {
    throw new Error(byteCheck.message ?? `"${file.name}" is not a valid image.`);
  }
  // Real old photos stay untouched (no parchment aging over faces!)
  const config = kind === 'photo' ? createOriginalProcessingConfig() : createDefaultProcessingConfig();
  let rendered;
  try {
    rendered = await processOriginalBlob(file, config);
  } catch (err) {
    throw new Error(`Could not process "${file.name}"${err instanceof Error ? `: ${err.message}` : '.'}`);
  }
  return {
    originalBlob: file,
    processedBlob: rendered.blob,
    mimeType: byteCheck.mimeType,
    processingConfig: config,
    imageMetadata: {
      originalWidth: rendered.originalWidth,
      originalHeight: rendered.originalHeight,
      processedWidth: rendered.width,
      processedHeight: rendered.height,
      mimeType: byteCheck.mimeType,
      originalBytes: file.size,
      processedBytes: rendered.blob.size,
    },
  };
}
