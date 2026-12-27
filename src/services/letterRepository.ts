import { createStore, del, get, keys, set } from 'idb-keyval';
import { APP_CONFIG } from '../app/config';
import type {
  LetterEvent,
  LetterEventType,
  LetterMetadata,
  LetterStatus,
  LetterSummary,
} from '../domain/letter';
import { SEALED_LETTER_MESSAGE, isLetterSealed } from '../domain/letter';
import {
  extensionForMime,
  type AllowedImageMimeType,
  type ImageMetadata,
  type LetterPageRecord,
  type PageKind,
} from '../domain/page';
import {
  ProcessingConfigSchema,
  createDefaultProcessingConfig,
  type ProcessingConfig,
} from '../domain/processing';
import { getSupabaseClient } from './supabase';

export interface AddPageInput {
  letterId: string;
  originalBlob: Blob;
  processedBlob: Blob;
  mimeType: AllowedImageMimeType;
  processingConfig?: ProcessingConfig;
  imageMetadata: ImageMetadata;
  kind?: PageKind;
  caption?: string | null;
  photoDate?: string | null;
}

export interface UpdatePageProcessingInput {
  letterId: string;
  pageId: string;
  processedBlob: Blob;
  processingConfig: ProcessingConfig;
  processedWidth: number;
  processedHeight: number;
  processedBytes: number;
}

export interface ReplacePageInput {
  letterId: string;
  pageId: string;
  originalBlob: Blob;
  processedBlob: Blob;
  mimeType: AllowedImageMimeType;
  processingConfig: ProcessingConfig;
  imageMetadata: ImageMetadata;
}

export interface LetterDetail {
  letter: LetterSummary;
  pages: LetterPageRecord[];
  events: LetterEvent[];
}

export interface LetterTimestamps {
  sentAt?: string | null;
  openedAt?: string | null;
  revokedAt?: string | null;
  scheduledDeliveryAt?: string | null;
}

export interface LetterRepository {
  listLetters(senderId: string): Promise<LetterSummary[]>;
  getLetter(letterId: string): Promise<LetterDetail | null>;
  createLetter(senderId: string, metadata?: Partial<LetterMetadata>): Promise<LetterSummary>;
  updateLetterMetadata(letterId: string, metadata: Partial<LetterMetadata>): Promise<LetterSummary>;
  updateLetterStatus(
    letterId: string,
    status: LetterStatus,
    timestamps?: LetterTimestamps,
  ): Promise<void>;
  saveLocalRecipientEcho(letterId: string, message: string, sentAt: string): Promise<void>;
  recordLocalEvent(letterId: string, eventType: LetterEventType): Promise<void>;
  deleteLetter(letterId: string): Promise<void>;
  addPage(input: AddPageInput): Promise<LetterPageRecord>;
  updatePageCaption(
    letterId: string,
    pageId: string,
    caption: string | null,
    photoDate: string | null,
  ): Promise<void>;
  getPageOriginalBlob(letterId: string, pageId: string): Promise<Blob>;
  updatePageProcessing(input: UpdatePageProcessingInput): Promise<LetterPageRecord>;
  replacePage(input: ReplacePageInput): Promise<LetterPageRecord>;
  deletePage(letterId: string, pageId: string): Promise<void>;
  reorderPages(letterId: string, orderedPageIds: string[]): Promise<void>;
}

// ---------------------------------------------------------------------------
// Local-first IndexedDB implementation (works immediately with zero backend!)
// ---------------------------------------------------------------------------
interface LocalLetterRow {
  id: string;
  senderId: string;
  recipientName: string;
  recipientEmail: string | null;
  title: string | null;
  messageNote: string | null;
  status: LetterStatus;
  allowDownload: boolean;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  openedAt: string | null;
  revokedAt: string | null;
  scheduledDeliveryAt: string | null;
  recipientEcho?: string | null;
  recipientEchoAt?: string | null;
}

interface LocalPageRow {
  id: string;
  letterId: string;
  pageOrder: number;
  kind?: PageKind;
  caption?: string | null;
  photoDate?: string | null;
  originalKey: string;
  processedKey: string;
  processingConfig: ProcessingConfig;
  imageMetadata: ImageMetadata;
  createdAt: string;
  updatedAt: string;
}

const letterStore = createStore('lpo-letters-db', 'letters');
const pageStore = createStore('lpo-pages-db', 'pages');
const eventStore = createStore('lpo-events-db', 'events');
const blobStore = createStore('lpo-blobs-db', 'blobs');

// Keep track of object URLs created in this tab so we can reuse cleanly
const objectUrlCache = new Map<string, { url: string; version: string }>();

function getOrCreateBlobUrl(key: string, blob: Blob, version: string): string {
  const existing = objectUrlCache.get(key);
  if (existing && existing.version === version) {
    return existing.url;
  }
  if (existing) {
    URL.revokeObjectURL(existing.url);
  }
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, { url, version });
  return url;
}

function releaseBlobUrl(key: string): void {
  const existing = objectUrlCache.get(key);
  if (existing) {
    URL.revokeObjectURL(existing.url);
    objectUrlCache.delete(key);
  }
}

class LocalLetterRepository implements LetterRepository {
  private async assertEditable(letterId: string): Promise<void> {
    const row = await get<LocalLetterRow>(letterId, letterStore);
    if (row && isLetterSealed(row.status)) throw new Error(SEALED_LETTER_MESSAGE);
  }

  async listLetters(senderId: string): Promise<LetterSummary[]> {
    const allKeys = await keys<string>(letterStore);
    const rows: LocalLetterRow[] = [];
    for (const k of allKeys) {
      const row = await get<LocalLetterRow>(k, letterStore);
      if (row && row.senderId === senderId) {
        rows.push(row);
      }
    }
    rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    const allPageKeys = await keys<string>(pageStore);
    const allPages: LocalPageRow[] = [];
    for (const pk of allPageKeys) {
      const p = await get<LocalPageRow>(pk, pageStore);
      if (p) allPages.push(p);
    }

    const summaries: LetterSummary[] = [];
    for (const row of rows) {
      const pages = allPages
        .filter((p) => p.letterId === row.id)
        .sort((a, b) => a.pageOrder - b.pageOrder);
      let coverThumbnailUrl: string | null = null;
      const firstPage = pages[0];
      if (firstPage) {
        const blob = await get<Blob>(firstPage.processedKey, blobStore);
        if (blob) {
          coverThumbnailUrl = getOrCreateBlobUrl(
            firstPage.processedKey,
            blob,
            firstPage.updatedAt,
          );
        }
      }
      summaries.push({
        ...row,
        pageCount: pages.length,
        coverThumbnailUrl,
      });
    }
    return summaries;
  }

  async getLetter(letterId: string): Promise<LetterDetail | null> {
    const row = await get<LocalLetterRow>(letterId, letterStore);
    if (!row) return null;

    const allPageKeys = await keys<string>(pageStore);
    const pageRows: LocalPageRow[] = [];
    for (const k of allPageKeys) {
      const p = await get<LocalPageRow>(k, pageStore);
      if (p && p.letterId === letterId) pageRows.push(p);
    }
    pageRows.sort((a, b) => a.pageOrder - b.pageOrder);

    const pages: LetterPageRecord[] = [];
    for (const p of pageRows) {
      const origBlob = await get<Blob>(p.originalKey, blobStore);
      const procBlob = await get<Blob>(p.processedKey, blobStore);
      const originalUrl = origBlob ? getOrCreateBlobUrl(p.originalKey, origBlob, p.createdAt) : '';
      const processedUrl = procBlob ? getOrCreateBlobUrl(p.processedKey, procBlob, p.updatedAt) : originalUrl;
      const parsedConfig = ProcessingConfigSchema.safeParse(p.processingConfig);
      pages.push({
        id: p.id,
        letterId: p.letterId,
        pageOrder: p.pageOrder,
        kind: p.kind ?? 'letter_page',
        caption: p.caption ?? null,
        photoDate: p.photoDate ?? null,
        originalUrl,
        processedUrl,
        originalPath: p.originalKey,
        processedPath: p.processedKey,
        processingConfig: parsedConfig.success ? parsedConfig.data : createDefaultProcessingConfig(),
        imageMetadata: p.imageMetadata,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      });
    }

    const allEventKeys = await keys<string>(eventStore);
    const events: LetterEvent[] = [];
    for (const ek of allEventKeys) {
      const ev = await get<LetterEvent>(ek, eventStore);
      if (ev && ev.letterId === letterId) events.push(ev);
    }
    events.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      letter: {
        ...row,
        pageCount: pages.length,
        coverThumbnailUrl: pages[0]?.processedUrl ?? null,
      },
      pages,
      events,
    };
  }

  async createLetter(senderId: string, metadata?: Partial<LetterMetadata>): Promise<LetterSummary> {
    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const row: LocalLetterRow = {
      id,
      senderId,
      recipientName: metadata?.recipientName?.trim() ?? '',
      recipientEmail: metadata?.recipientEmail?.trim() || null,
      title: metadata?.title?.trim() || null,
      messageNote: metadata?.messageNote?.trim() || null,
      status: 'draft',
      allowDownload: metadata?.allowDownload ?? true,
      createdAt: now,
      updatedAt: now,
      sentAt: null,
      openedAt: null,
      revokedAt: null,
      scheduledDeliveryAt: null,
      recipientEcho: null,
      recipientEchoAt: null,
    };
    await set(id, row, letterStore);

    const event: LetterEvent = {
      id: crypto.randomUUID(),
      letterId: id,
      eventType: 'created',
      createdAt: now,
    };
    await set(event.id, event, eventStore);

    return { ...row, pageCount: 0, coverThumbnailUrl: null };
  }

  async updateLetterMetadata(
    letterId: string,
    metadata: Partial<LetterMetadata>,
  ): Promise<LetterSummary> {
    await this.assertEditable(letterId);
    const row = await get<LocalLetterRow>(letterId, letterStore);
    if (!row) throw new Error('Letter not found.');
    const updated: LocalLetterRow = {
      ...row,
      recipientName: metadata.recipientName !== undefined ? metadata.recipientName.trim() : row.recipientName,
      recipientEmail:
        metadata.recipientEmail !== undefined ? (metadata.recipientEmail?.trim() || null) : row.recipientEmail,
      title: metadata.title !== undefined ? (metadata.title?.trim() || null) : row.title,
      messageNote: metadata.messageNote !== undefined ? (metadata.messageNote?.trim() || null) : row.messageNote,
      allowDownload: metadata.allowDownload ?? row.allowDownload,
      updatedAt: new Date().toISOString(),
    };
    await set(letterId, updated, letterStore);
    const detail = await this.getLetter(letterId);
    if (!detail) throw new Error('Letter could not be loaded.');
    return detail.letter;
  }

  async updateLetterStatus(
    letterId: string,
    status: LetterStatus,
    timestamps?: LetterTimestamps,
  ): Promise<void> {
    const row = await get<LocalLetterRow>(letterId, letterStore);
    if (!row) return;
    const updated: LocalLetterRow = {
      ...row,
      status,
      sentAt: timestamps?.sentAt !== undefined ? timestamps.sentAt : row.sentAt,
      openedAt: timestamps?.openedAt !== undefined ? timestamps.openedAt : row.openedAt,
      revokedAt: timestamps?.revokedAt !== undefined ? timestamps.revokedAt : row.revokedAt,
      scheduledDeliveryAt:
        timestamps?.scheduledDeliveryAt !== undefined
          ? timestamps.scheduledDeliveryAt
          : row.scheduledDeliveryAt,
      updatedAt: new Date().toISOString(),
    };
    await set(letterId, updated, letterStore);
  }

  async recordLocalEvent(letterId: string, eventType: LetterEventType): Promise<void> {
    const event: LetterEvent = {
      id: crypto.randomUUID(),
      letterId,
      eventType,
      createdAt: new Date().toISOString(),
    };
    await set(event.id, event, eventStore);
  }

  async deleteLetter(letterId: string): Promise<void> {
    const allPageKeys = await keys<string>(pageStore);
    for (const k of allPageKeys) {
      const p = await get<LocalPageRow>(k, pageStore);
      if (p && p.letterId === letterId) {
        releaseBlobUrl(p.originalKey);
        releaseBlobUrl(p.processedKey);
        await del(p.originalKey, blobStore);
        await del(p.processedKey, blobStore);
        await del(k, pageStore);
      }
    }
    const allEventKeys = await keys<string>(eventStore);
    for (const ek of allEventKeys) {
      const ev = await get<LetterEvent>(ek, eventStore);
      if (ev && ev.letterId === letterId) {
        await del(ek, eventStore);
      }
    }
    await del(letterId, letterStore);
  }

  async addPage(input: AddPageInput): Promise<LetterPageRecord> {
    await this.assertEditable(input.letterId);
    const detail = await this.getLetter(input.letterId);
    if (!detail) throw new Error('Letter not found.');

    const now = new Date().toISOString();
    const pageId = crypto.randomUUID();
    const originalKey = `${input.letterId}/${pageId}/original.${extensionForMime(input.mimeType)}`;
    const processedKey = `${input.letterId}/${pageId}/processed.webp`;
    const config = input.processingConfig ?? createDefaultProcessingConfig();

    await set(originalKey, input.originalBlob, blobStore);
    await set(processedKey, input.processedBlob, blobStore);

    const row: LocalPageRow = {
      id: pageId,
      letterId: input.letterId,
      pageOrder: detail.pages.length,
      kind: input.kind ?? 'letter_page',
      caption: input.caption ?? null,
      photoDate: input.photoDate ?? null,
      originalKey,
      processedKey,
      processingConfig: config,
      imageMetadata: input.imageMetadata,
      createdAt: now,
      updatedAt: now,
    };
    await set(pageId, row, pageStore);
    await this.touchLetter(input.letterId, now);

    return {
      id: pageId,
      letterId: input.letterId,
      pageOrder: row.pageOrder,
      kind: row.kind,
      caption: row.caption,
      photoDate: row.photoDate,
      originalUrl: getOrCreateBlobUrl(originalKey, input.originalBlob, now),
      processedUrl: getOrCreateBlobUrl(processedKey, input.processedBlob, now),
      originalPath: originalKey,
      processedPath: processedKey,
      processingConfig: config,
      imageMetadata: input.imageMetadata,
      createdAt: now,
      updatedAt: now,
    };
  }

  async updatePageCaption(
    letterId: string,
    pageId: string,
    caption: string | null,
    photoDate: string | null,
  ): Promise<void> {
    await this.assertEditable(letterId);
    const p = await get<LocalPageRow>(pageId, pageStore);
    if (!p || p.letterId !== letterId) return;
    const now = new Date().toISOString();
    await set(
      pageId,
      {
        ...p,
        caption: caption?.trim().slice(0, 140) || null,
        photoDate: photoDate?.trim().slice(0, 32) || null,
        updatedAt: now,
      },
      pageStore,
    );
    await this.touchLetter(letterId, now);
  }

  async getPageOriginalBlob(letterId: string, pageId: string): Promise<Blob> {
    const p = await get<LocalPageRow>(pageId, pageStore);
    if (!p || p.letterId !== letterId) throw new Error('Page not found.');
    const blob = await get<Blob>(p.originalKey, blobStore);
    if (!blob) throw new Error('Original photograph could not be found.');
    return blob;
  }

  async updatePageProcessing(input: UpdatePageProcessingInput): Promise<LetterPageRecord> {
    await this.assertEditable(input.letterId);
    const p = await get<LocalPageRow>(input.pageId, pageStore);
    if (!p || p.letterId !== input.letterId) throw new Error('Page not found.');

    const now = new Date().toISOString();
    await set(p.processedKey, input.processedBlob, blobStore);

    const updated: LocalPageRow = {
      ...p,
      processingConfig: input.processingConfig,
      imageMetadata: {
        ...p.imageMetadata,
        processedWidth: input.processedWidth,
        processedHeight: input.processedHeight,
        processedBytes: input.processedBytes,
      },
      updatedAt: now,
    };
    await set(p.id, updated, pageStore);
    await this.touchLetter(input.letterId, now);

    const origBlob = await get<Blob>(p.originalKey, blobStore);
    return {
      id: updated.id,
      letterId: updated.letterId,
      pageOrder: updated.pageOrder,
      originalUrl: origBlob ? getOrCreateBlobUrl(p.originalKey, origBlob, p.createdAt) : '',
      processedUrl: getOrCreateBlobUrl(p.processedKey, input.processedBlob, now),
      originalPath: p.originalKey,
      processedPath: p.processedKey,
      processingConfig: updated.processingConfig,
      imageMetadata: updated.imageMetadata,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async replacePage(input: ReplacePageInput): Promise<LetterPageRecord> {
    await this.assertEditable(input.letterId);
    const p = await get<LocalPageRow>(input.pageId, pageStore);
    if (!p || p.letterId !== input.letterId) throw new Error('Page not found.');

    const now = new Date().toISOString();
    const newOriginalKey = `${input.letterId}/${input.pageId}/original.${extensionForMime(input.mimeType)}`;
    if (newOriginalKey !== p.originalKey) {
      releaseBlobUrl(p.originalKey);
      await del(p.originalKey, blobStore);
    }

    await set(newOriginalKey, input.originalBlob, blobStore);
    await set(p.processedKey, input.processedBlob, blobStore);

    const updated: LocalPageRow = {
      ...p,
      originalKey: newOriginalKey,
      processingConfig: input.processingConfig,
      imageMetadata: input.imageMetadata,
      createdAt: now,
      updatedAt: now,
    };
    await set(p.id, updated, pageStore);
    await this.touchLetter(input.letterId, now);

    return {
      id: updated.id,
      letterId: updated.letterId,
      pageOrder: updated.pageOrder,
      originalUrl: getOrCreateBlobUrl(newOriginalKey, input.originalBlob, now),
      processedUrl: getOrCreateBlobUrl(p.processedKey, input.processedBlob, now),
      originalPath: newOriginalKey,
      processedPath: p.processedKey,
      processingConfig: updated.processingConfig,
      imageMetadata: updated.imageMetadata,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async deletePage(letterId: string, pageId: string): Promise<void> {
    await this.assertEditable(letterId);
    const p = await get<LocalPageRow>(pageId, pageStore);
    if (!p || p.letterId !== letterId) return;
    releaseBlobUrl(p.originalKey);
    releaseBlobUrl(p.processedKey);
    await del(p.originalKey, blobStore);
    await del(p.processedKey, blobStore);
    await del(pageId, pageStore);

    // Compact remaining pageOrder cleanly
    const detail = await this.getLetter(letterId);
    if (detail) {
      await this.reorderPages(
        letterId,
        detail.pages.map((item) => item.id),
      );
    }
  }

  async reorderPages(letterId: string, orderedPageIds: string[]): Promise<void> {
    await this.assertEditable(letterId);
    const now = new Date().toISOString();
    for (let i = 0; i < orderedPageIds.length; i++) {
      const pageId = orderedPageIds[i]!;
      const p = await get<LocalPageRow>(pageId, pageStore);
      if (p && p.letterId === letterId) {
        await set(pageId, { ...p, pageOrder: i, updatedAt: now }, pageStore);
      }
    }
    await this.touchLetter(letterId, now);
  }

  async saveLocalRecipientEcho(letterId: string, message: string, sentAt: string): Promise<void> {
    const letter = await get<LocalLetterRow>(letterId, letterStore);
    if (!letter) return;
    if (letter.recipientEcho) {
      throw new Error('echo_already_sent');
    }
    await set(
      letterId,
      { ...letter, recipientEcho: message, recipientEchoAt: sentAt, updatedAt: sentAt },
      letterStore,
    );
  }

  private async touchLetter(letterId: string, iso: string): Promise<void> {
    const letter = await get<LocalLetterRow>(letterId, letterStore);
    if (letter) {
      await set(letterId, { ...letter, updatedAt: iso }, letterStore);
    }
  }
}

// ---------------------------------------------------------------------------
// Supabase implementation (active whenever VITE_SUPABASE_URL/KEY are set)
// ---------------------------------------------------------------------------
class SupabaseLetterRepository implements LetterRepository {
  private get client() {
    const c = getSupabaseClient();
    if (!c) throw new Error('Supabase client is not configured.');
    return c;
  }

  /** Friendly early check. The database policies are what actually enforce this. */
  private async assertEditable(letterId: string): Promise<void> {
    const { data, error } = await this.client
      .from('letters')
      .select('status')
      .eq('id', letterId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data && isLetterSealed(data.status as LetterStatus)) throw new Error(SEALED_LETTER_MESSAGE);
  }

  async listLetters(senderId: string): Promise<LetterSummary[]> {
    const { data, error } = await this.client
      .from('letters')
      .select('*, letter_pages(id, processed_image_path, page_order), envelopes(event_tag)')
      .eq('sender_id', senderId)
      .order('updated_at', { ascending: false });

    if (error) throw new Error(error.message);

    // All the thumbnails are asked for together, so a full drawer is no slower than one letter
    const summaries = await Promise.all((data ?? []).map(async (row): Promise<LetterSummary> => {
      const pages = ((row.letter_pages as Array<{ processed_image_path: string; page_order: number }>) ?? []).sort(
        (a, b) => a.page_order - b.page_order,
      );
      let coverThumbnailUrl: string | null = null;
      if (pages[0]?.processed_image_path) {
        const { data: signed } = await this.client.storage
          .from('letter-pages')
          .createSignedUrl(pages[0].processed_image_path, 1800);
        coverThumbnailUrl = signed?.signedUrl ?? null;
      }
      const envRaw = row.envelopes as
        | { event_tag?: string | null }
        | Array<{ event_tag?: string | null }>
        | null;
      const envObj = Array.isArray(envRaw) ? envRaw[0] : envRaw;
      return {
        id: row.id as string,
        senderId: row.sender_id as string,
        recipientName: (row.recipient_name as string) ?? '',
        recipientEmail: (row.recipient_email as string | null) ?? null,
        title: (row.title as string | null) ?? null,
        messageNote: (row.message_note as string | null) ?? null,
        status: row.status as LetterStatus,
        allowDownload: Boolean(row.allow_download),
        pageCount: pages.length,
        coverThumbnailUrl,
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
        sentAt: (row.sent_at as string | null) ?? null,
        openedAt: (row.opened_at as string | null) ?? null,
        revokedAt: (row.revoked_at as string | null) ?? null,
        scheduledDeliveryAt: (row.scheduled_delivery_at as string | null) ?? null,
        recipientEcho: (row.recipient_echo as string | null) ?? null,
        recipientEchoAt: (row.recipient_echo_at as string | null) ?? null,
        eventTag: envObj?.event_tag ?? null,
      };
    }));
    return summaries;
  }

  async getLetter(letterId: string): Promise<LetterDetail | null> {
    const { data: row, error } = await this.client
      .from('letters')
      .select('*')
      .eq('id', letterId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return null;

    const { data: pageRows, error: pageErr } = await this.client
      .from('letter_pages')
      .select('*')
      .eq('letter_id', letterId)
      .order('page_order', { ascending: true });
    if (pageErr) throw new Error(pageErr.message);

    const pages = await Promise.all((pageRows ?? []).map(async (p): Promise<LetterPageRecord> => {
      const [{ data: origSigned }, { data: procSigned }] = await Promise.all([
        this.client.storage.from('letter-originals').createSignedUrl(p.original_image_path as string, 1800),
        this.client.storage.from('letter-pages').createSignedUrl(p.processed_image_path as string, 1800),
      ]);
      const parsedConfig = ProcessingConfigSchema.safeParse(p.processing_config);
      return {
        id: p.id as string,
        letterId: p.letter_id as string,
        pageOrder: p.page_order as number,
        kind: (p.kind as PageKind | undefined) ?? 'letter_page',
        caption: (p.caption as string | null | undefined) ?? null,
        photoDate: (p.photo_date as string | null | undefined) ?? null,
        originalUrl: origSigned?.signedUrl ?? '',
        processedUrl: procSigned?.signedUrl ?? origSigned?.signedUrl ?? '',
        originalPath: p.original_image_path as string,
        processedPath: p.processed_image_path as string,
        processingConfig: parsedConfig.success ? parsedConfig.data : createDefaultProcessingConfig(),
        imageMetadata: p.image_metadata as ImageMetadata,
        createdAt: p.created_at as string,
        updatedAt: p.updated_at as string,
      };
    }));

    const { data: eventRows } = await this.client
      .from('letter_events')
      .select('*')
      .eq('letter_id', letterId)
      .order('created_at', { ascending: false });

    const events: LetterEvent[] = (eventRows ?? []).map((ev) => ({
      id: ev.id as string,
      letterId: ev.letter_id as string,
      eventType: ev.event_type as LetterEvent['eventType'],
      createdAt: ev.created_at as string,
    }));

    return {
      letter: {
        id: row.id as string,
        senderId: row.sender_id as string,
        recipientName: (row.recipient_name as string) ?? '',
        recipientEmail: (row.recipient_email as string | null) ?? null,
        title: (row.title as string | null) ?? null,
        messageNote: (row.message_note as string | null) ?? null,
        status: row.status as LetterStatus,
        allowDownload: Boolean(row.allow_download),
        pageCount: pages.length,
        coverThumbnailUrl: pages[0]?.processedUrl ?? null,
        createdAt: row.created_at as string,
        updatedAt: row.updated_at as string,
        sentAt: (row.sent_at as string | null) ?? null,
        openedAt: (row.opened_at as string | null) ?? null,
        revokedAt: (row.revoked_at as string | null) ?? null,
        scheduledDeliveryAt: (row.scheduled_delivery_at as string | null) ?? null,
        recipientEcho: (row.recipient_echo as string | null) ?? null,
        recipientEchoAt: (row.recipient_echo_at as string | null) ?? null,
      },
      pages,
      events,
    };
  }

  async createLetter(senderId: string, metadata?: Partial<LetterMetadata>): Promise<LetterSummary> {
    const { data, error } = await this.client
      .from('letters')
      .insert({
        sender_id: senderId,
        recipient_name: metadata?.recipientName?.trim() ?? '',
        recipient_email: metadata?.recipientEmail?.trim() || null,
        title: metadata?.title?.trim() || null,
        message_note: metadata?.messageNote?.trim() || null,
        allow_download: metadata?.allowDownload ?? true,
        status: 'draft',
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await this.client.from('letter_events').insert({
      letter_id: data.id,
      event_type: 'created',
    });

    return {
      id: data.id as string,
      senderId: data.sender_id as string,
      recipientName: (data.recipient_name as string) ?? '',
      recipientEmail: (data.recipient_email as string | null) ?? null,
      title: (data.title as string | null) ?? null,
      messageNote: (data.message_note as string | null) ?? null,
      status: data.status as LetterStatus,
      allowDownload: Boolean(data.allow_download),
      pageCount: 0,
      coverThumbnailUrl: null,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
      sentAt: null,
      openedAt: null,
      revokedAt: null,
      scheduledDeliveryAt: null,
      recipientEcho: null,
      recipientEchoAt: null,
    };
  }

  async updateLetterMetadata(
    letterId: string,
    metadata: Partial<LetterMetadata>,
  ): Promise<LetterSummary> {
    await this.assertEditable(letterId);
    const patch: Record<string, unknown> = {};
    if (metadata.recipientName !== undefined) patch.recipient_name = metadata.recipientName.trim();
    if (metadata.recipientEmail !== undefined) patch.recipient_email = metadata.recipientEmail?.trim() || null;
    if (metadata.title !== undefined) patch.title = metadata.title?.trim() || null;
    if (metadata.messageNote !== undefined) patch.message_note = metadata.messageNote?.trim() || null;
    if (metadata.allowDownload !== undefined) patch.allow_download = metadata.allowDownload;

    const { error } = await this.client.from('letters').update(patch).eq('id', letterId);
    if (error) throw new Error(error.message);

    const detail = await this.getLetter(letterId);
    if (!detail) throw new Error('Letter not found after update.');
    return detail.letter;
  }

  async updateLetterStatus(
    letterId: string,
    status: LetterStatus,
    timestamps?: LetterTimestamps,
  ): Promise<void> {
    const patch: Record<string, unknown> = { status };
    if (timestamps?.sentAt !== undefined) patch.sent_at = timestamps.sentAt;
    if (timestamps?.openedAt !== undefined) patch.opened_at = timestamps.openedAt;
    if (timestamps?.revokedAt !== undefined) patch.revoked_at = timestamps.revokedAt;
    if (timestamps?.scheduledDeliveryAt !== undefined) {
      patch.scheduled_delivery_at = timestamps.scheduledDeliveryAt;
    }
    await this.client.from('letters').update(patch).eq('id', letterId);
  }

  async recordLocalEvent(letterId: string, eventType: LetterEventType): Promise<void> {
    if (!['created', 'sent', 'link_issued', 'revoked'].includes(eventType)) return;
    await this.client.from('letter_events').insert({ letter_id: letterId, event_type: eventType });
  }

  async deleteLetter(letterId: string): Promise<void> {
    const detail = await this.getLetter(letterId);
    if (detail) {
      // A sealed letter's files are protected, so stop its link first. If a later step fails,
      // the letter is still listed and can be deleted again: no photograph is left behind.
      if (isLetterSealed(detail.letter.status)) {
        const { error: revokeErr } = await this.client.functions.invoke('manage-delivery-link', {
          body: { action: 'revoke', letterId },
        });
        if (revokeErr) throw new Error('Could not stop the shared link, so nothing was deleted.');
      }
      const origPaths = detail.pages.map((p) => p.originalPath);
      const procPaths = detail.pages.map((p) => p.processedPath);
      if (origPaths.length > 0) {
        const { error: oErr } = await this.client.storage.from('letter-originals').remove(origPaths);
        if (oErr) throw new Error(oErr.message);
      }
      if (procPaths.length > 0) {
        const { error: pErr } = await this.client.storage.from('letter-pages').remove(procPaths);
        if (pErr) throw new Error(pErr.message);
      }
    }
    const { error } = await this.client.from('letters').delete().eq('id', letterId);
    if (error) throw new Error(error.message);
  }

  async addPage(input: AddPageInput): Promise<LetterPageRecord> {
    await this.assertEditable(input.letterId);
    const { data: userData } = await this.client.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) throw new Error('You must be signed in to upload pages.');

    const detail = await this.getLetter(input.letterId);
    if (!detail) throw new Error('Letter not found.');

    const pageId = crypto.randomUUID();
    const origPath = `${uid}/${input.letterId}/${pageId}/original.${extensionForMime(input.mimeType)}`;
    const procPath = `${uid}/${input.letterId}/${pageId}/processed.webp`;
    const config = input.processingConfig ?? createDefaultProcessingConfig();

    const { error: oErr } = await this.client.storage
      .from('letter-originals')
      .upload(origPath, input.originalBlob, { contentType: input.mimeType, upsert: false });
    if (oErr) throw new Error(oErr.message);

    const { error: pErr } = await this.client.storage
      .from('letter-pages')
      .upload(procPath, input.processedBlob, { contentType: input.processedBlob.type || 'image/webp', upsert: true });
    if (pErr) {
      await this.client.storage.from('letter-originals').remove([origPath]);
      throw new Error(pErr.message);
    }

    const { data, error } = await this.client
      .from('letter_pages')
      .insert({
        id: pageId,
        letter_id: input.letterId,
        kind: input.kind ?? 'letter_page',
        caption: input.caption?.trim().slice(0, 140) || null,
        photo_date: input.photoDate?.trim().slice(0, 32) || null,
        original_image_path: origPath,
        processed_image_path: procPath,
        page_order: detail.pages.length,
        processing_config: config,
        image_metadata: input.imageMetadata,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    const { data: origSigned } = await this.client.storage
      .from('letter-originals')
      .createSignedUrl(origPath, 1800);
    const { data: procSigned } = await this.client.storage
      .from('letter-pages')
      .createSignedUrl(procPath, 1800);

    return {
      id: data.id as string,
      letterId: input.letterId,
      pageOrder: data.page_order as number,
      kind: (data.kind as PageKind | undefined) ?? 'letter_page',
      caption: (data.caption as string | null | undefined) ?? null,
      photoDate: (data.photo_date as string | null | undefined) ?? null,
      originalUrl: origSigned?.signedUrl ?? '',
      processedUrl: procSigned?.signedUrl ?? '',
      originalPath: origPath,
      processedPath: procPath,
      processingConfig: config,
      imageMetadata: input.imageMetadata,
      createdAt: data.created_at as string,
      updatedAt: data.updated_at as string,
    };
  }

  async updatePageCaption(
    letterId: string,
    pageId: string,
    caption: string | null,
    photoDate: string | null,
  ): Promise<void> {
    await this.assertEditable(letterId);
    const { error } = await this.client
      .from('letter_pages')
      .update({
        caption: caption?.trim().slice(0, 140) || null,
        photo_date: photoDate?.trim().slice(0, 32) || null,
      })
      .eq('id', pageId)
      .eq('letter_id', letterId);
    if (error) throw new Error(error.message);
  }

  async getPageOriginalBlob(letterId: string, pageId: string): Promise<Blob> {
    const { data: p, error } = await this.client
      .from('letter_pages')
      .select('original_image_path')
      .eq('id', pageId)
      .eq('letter_id', letterId)
      .single();
    if (error) throw new Error(error.message);

    const { data: blob, error: dlErr } = await this.client.storage
      .from('letter-originals')
      .download(p.original_image_path as string);
    if (dlErr || !blob) throw new Error(dlErr?.message ?? 'Could not download original image.');
    return blob;
  }

  async updatePageProcessing(input: UpdatePageProcessingInput): Promise<LetterPageRecord> {
    await this.assertEditable(input.letterId);
    const { data: existing, error } = await this.client
      .from('letter_pages')
      .select('*')
      .eq('id', input.pageId)
      .eq('letter_id', input.letterId)
      .single();
    if (error) throw new Error(error.message);

    const procPath = existing.processed_image_path as string;
    const { error: uErr } = await this.client.storage
      .from('letter-pages')
      .upload(procPath, input.processedBlob, { contentType: input.processedBlob.type || 'image/webp', upsert: true });
    if (uErr) throw new Error(uErr.message);

    const nextMeta: ImageMetadata = {
      ...(existing.image_metadata as ImageMetadata),
      processedWidth: input.processedWidth,
      processedHeight: input.processedHeight,
      processedBytes: input.processedBytes,
    };

    const { data: updated, error: dbErr } = await this.client
      .from('letter_pages')
      .update({
        processing_config: input.processingConfig,
        image_metadata: nextMeta,
      })
      .eq('id', input.pageId)
      .select()
      .single();
    if (dbErr) throw new Error(dbErr.message);

    const { data: origSigned } = await this.client.storage
      .from('letter-originals')
      .createSignedUrl(existing.original_image_path as string, 1800);
    const { data: procSigned } = await this.client.storage
      .from('letter-pages')
      .createSignedUrl(procPath, 1800);

    return {
      id: updated.id as string,
      letterId: input.letterId,
      pageOrder: updated.page_order as number,
      originalUrl: origSigned?.signedUrl ?? '',
      processedUrl: procSigned?.signedUrl ?? '',
      originalPath: existing.original_image_path as string,
      processedPath: procPath,
      processingConfig: input.processingConfig,
      imageMetadata: nextMeta,
      createdAt: updated.created_at as string,
      updatedAt: updated.updated_at as string,
    };
  }

  async replacePage(input: ReplacePageInput): Promise<LetterPageRecord> {
    await this.assertEditable(input.letterId);
    const { data: existing, error } = await this.client
      .from('letter_pages')
      .select('*')
      .eq('id', input.pageId)
      .eq('letter_id', input.letterId)
      .single();
    if (error) throw new Error(error.message);

    const origPath = existing.original_image_path as string;
    const procPath = existing.processed_image_path as string;

    const { error: oErr } = await this.client.storage
      .from('letter-originals')
      .upload(origPath, input.originalBlob, { contentType: input.mimeType, upsert: true });
    if (oErr) throw new Error(oErr.message);

    const { error: pErr } = await this.client.storage
      .from('letter-pages')
      .upload(procPath, input.processedBlob, { contentType: input.processedBlob.type || 'image/webp', upsert: true });
    if (pErr) throw new Error(pErr.message);

    const { data: updated, error: dbErr } = await this.client
      .from('letter_pages')
      .update({
        processing_config: input.processingConfig,
        image_metadata: input.imageMetadata,
      })
      .eq('id', input.pageId)
      .select()
      .single();
    if (dbErr) throw new Error(dbErr.message);

    const { data: origSigned } = await this.client.storage
      .from('letter-originals')
      .createSignedUrl(origPath, 1800);
    const { data: procSigned } = await this.client.storage
      .from('letter-pages')
      .createSignedUrl(procPath, 1800);

    return {
      id: updated.id as string,
      letterId: input.letterId,
      pageOrder: updated.page_order as number,
      originalUrl: origSigned?.signedUrl ?? '',
      processedUrl: procSigned?.signedUrl ?? '',
      originalPath: origPath,
      processedPath: procPath,
      processingConfig: input.processingConfig,
      imageMetadata: input.imageMetadata,
      createdAt: updated.created_at as string,
      updatedAt: updated.updated_at as string,
    };
  }

  async deletePage(letterId: string, pageId: string): Promise<void> {
    await this.assertEditable(letterId);
    const { data: existing } = await this.client
      .from('letter_pages')
      .select('original_image_path, processed_image_path')
      .eq('id', pageId)
      .eq('letter_id', letterId)
      .maybeSingle();

    if (existing) {
      await this.client.storage
        .from('letter-originals')
        .remove([existing.original_image_path as string]);
      await this.client.storage
        .from('letter-pages')
        .remove([existing.processed_image_path as string]);
    }
    const { error } = await this.client.from('letter_pages').delete().eq('id', pageId);
    if (error) throw new Error(error.message);

    const detail = await this.getLetter(letterId);
    if (detail && detail.pages.length > 0) {
      await this.reorderPages(
        letterId,
        detail.pages.map((p) => p.id),
      );
    }
  }

  async reorderPages(letterId: string, orderedPageIds: string[]): Promise<void> {
    await this.assertEditable(letterId);
    const { error } = await this.client.rpc('reorder_letter_pages', {
      p_letter_id: letterId,
      p_ordered_page_ids: orderedPageIds,
    });
    if (error) throw new Error(error.message);
  }

  async saveLocalRecipientEcho(): Promise<void> {
    // Handled via send-letter-echo Edge Function in Supabase mode
  }
}

let cachedRepo: LetterRepository | null = null;

export function getLetterRepository(): LetterRepository {
  if (!cachedRepo) {
    cachedRepo =
      APP_CONFIG.mode === 'supabase'
        ? new SupabaseLetterRepository()
        : new LocalLetterRepository();
  }
  return cachedRepo;
}
