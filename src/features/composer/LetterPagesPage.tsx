import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  ImagePlus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '../../components/Button';
import { StatusBadge } from '../../components/StatusBadge';
import { formatLetterTitle, type LetterSummary } from '../../domain/letter';
import {
  MAX_PAGES_PER_LETTER,
  movePageByDelta,
  validateImageFileBytes,
  validateImageFileMetadata,
  type LetterPageRecord,
} from '../../domain/page';
import { PAPER_PRESETS, createDefaultProcessingConfig } from '../../domain/processing';
import { processOriginalBlob } from '../../services/imagePipeline';
import { getLetterRepository } from '../../services/letterRepository';

export function LetterPagesPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [letter, setLetter] = useState<LetterSummary | null>(null);
  const [pages, setPages] = useState<LetterPageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [replacingPageId, setReplacingPageId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const loadLetter = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const detail = await getLetterRepository().getLetter(id);
      if (!detail) {
        setError('This letter could not be found.');
        setLetter(null);
        setPages([]);
        return;
      }
      setLetter(detail.letter);
      setPages(detail.pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load letter pages.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadLetter();
  }, [loadLetter]);

  async function ingestFiles(fileList: FileList | File[]) {
    if (!id) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    setError(null);
    const repo = getLetterRepository();
    const errors: string[] = [];
    let currentCount = pages.length;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]!;
        setUploadStatus(`Preparing page ${i + 1} of ${files.length}…`);

        const metaCheck = validateImageFileMetadata(file, currentCount);
        if (!metaCheck.ok) {
          errors.push(metaCheck.message ?? `Could not add "${file.name}".`);
          continue;
        }

        const byteCheck = await validateImageFileBytes(file);
        if (!byteCheck.ok || !byteCheck.mimeType) {
          errors.push(byteCheck.message ?? `"${file.name}" is not a valid image.`);
          continue;
        }

        try {
          const config = createDefaultProcessingConfig();
          const rendered = await processOriginalBlob(file, config);
          const createdPage = await repo.addPage({
            letterId: id,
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
          });
          setPages((prev) => [...prev, createdPage]);
          currentCount += 1;
        } catch (err) {
          errors.push(
            err instanceof Error
              ? `Could not process "${file.name}": ${err.message}`
              : `Could not process "${file.name}".`,
          );
        }
      }

      if (errors.length > 0) {
        setError(errors.join(' '));
      }
    } finally {
      setUploading(false);
      setUploadStatus(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  }

  async function handleReplaceFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const targetPageId = replacingPageId;
    if (replaceInputRef.current) replaceInputRef.current.value = '';
    setReplacingPageId(null);
    if (!file || !id || !targetPageId) return;

    setUploading(true);
    setUploadStatus('Replacing page…');
    setError(null);
    try {
      const metaCheck = validateImageFileMetadata(file, 0);
      if (!metaCheck.ok) {
        setError(metaCheck.message ?? 'Invalid image.');
        return;
      }
      const byteCheck = await validateImageFileBytes(file);
      if (!byteCheck.ok || !byteCheck.mimeType) {
        setError(byteCheck.message ?? 'Could not verify image format.');
        return;
      }
      const config = createDefaultProcessingConfig();
      const rendered = await processOriginalBlob(file, config);
      const updated = await getLetterRepository().replacePage({
        letterId: id,
        pageId: targetPageId,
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
      });
      setPages((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not replace page.');
    } finally {
      setUploading(false);
      setUploadStatus(null);
    }
  }

  async function handleMove(index: number, delta: -1 | 1) {
    if (!id) return;
    const reordered = movePageByDelta(pages, index, delta).map((p, idx) => ({
      ...p,
      pageOrder: idx,
    }));
    setPages(reordered);
    try {
      await getLetterRepository().reorderPages(
        id,
        reordered.map((p) => p.id),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reorder pages.');
      void loadLetter();
    }
  }

  async function handleDeletePage(pageId: string, displayIndex: number) {
    if (!id) return;
    if (!window.confirm(`Remove Page ${displayIndex + 1} from this letter?`)) return;
    try {
      await getLetterRepository().deletePage(id, pageId);
      setPages((prev) =>
        prev
          .filter((p) => p.id !== pageId)
          .map((p, idx) => ({ ...p, pageOrder: idx })),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove page.');
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files.length > 0) {
      void ingestFiles(e.dataTransfer.files);
    }
  }

  if (loading) {
    return (
      <div className="py-16 text-center text-sm text-[var(--color-ink-muted)]">
        Opening your letter pages…
      </div>
    );
  }

  if (!letter) {
    return (
      <div className="paper-surface mx-auto max-w-md rounded-[14px] p-8 text-center">
        <p className="text-[var(--color-ink)]">{error ?? 'Letter not found.'}</p>
        <div className="mt-4">
          <Link to="/letters" className="text-sm font-medium text-[var(--color-terracotta)] underline">
            Return to My Letters
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/letters"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>My letters</span>
        </Link>
        <StatusBadge status={letter.status} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-medium text-[var(--color-ink)]">
            {formatLetterTitle(letter)}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Upload your handwritten pages in order. Originals stay completely untouched.
          </p>
        </div>
        <p className="font-mono-meta text-xs text-[var(--color-ink-muted)]">
          {pages.length} / {MAX_PAGES_PER_LETTER} pages
        </p>
      </div>

      {/* Upload / Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={handleDrop}
        className={`rounded-[14px] border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
          isDraggingOver
            ? 'border-[var(--color-terracotta)] bg-[var(--color-parchment)]'
            : 'border-[var(--color-linen)] bg-[#fffdf9]'
        }`}
      >
        <Upload className="mx-auto h-7 w-7 text-[var(--color-sepia)]" aria-hidden="true" />
        <p className="mt-3 text-base font-medium text-[var(--color-ink)]">
          Add handwritten pages
        </p>
        <p className="mt-1 text-xs sm:text-sm text-[var(--color-ink-muted)]">
          JPEG, PNG, or WebP up to 15 MB each. Drag & drop on desktop, or snap directly on your phone.
        </p>

        <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
          <Button
            variant="primary"
            disabled={uploading || pages.length >= MAX_PAGES_PER_LETTER}
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Take photo</span>
          </Button>
          <Button
            variant="secondary"
            disabled={uploading || pages.length >= MAX_PAGES_PER_LETTER}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            <span>Choose photos</span>
          </Button>
        </div>

        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          onChange={(e) => e.target.files && void ingestFiles(e.target.files)}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={(e) => e.target.files && void ingestFiles(e.target.files)}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => void handleReplaceFile(e)}
        />

        {uploadStatus && (
          <p className="mt-4 text-sm font-medium text-[var(--color-terracotta)]">
            {uploadStatus}
          </p>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-[10px] border border-[#e3c3c1] bg-[#fbefee] px-4 py-3 text-sm text-[var(--color-danger)]">
          {error}
        </div>
      )}

      {/* Pages Grid */}
      {pages.length > 0 && (
        <section aria-label="Uploaded pages" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pages.map((page, index) => (
            <article key={page.id} className="paper-card flex flex-col overflow-hidden rounded-[12px]">
              <button
                type="button"
                onClick={() => navigate(`/letters/${letter.id}/pages/${page.id}/edit`)}
                className="relative aspect-[3/4] w-full bg-[var(--color-parchment)] overflow-hidden cursor-pointer group"
                aria-label={`Edit Page ${index + 1}`}
              >
                <img
                  src={page.processedUrl}
                  alt={`Handwritten page ${index + 1}`}
                  className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.015]"
                />
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[#2b231d]/85 px-2.5 py-0.5 font-mono-meta text-xs text-[#fffdf9] shadow-sm">
                  Page {index + 1}
                </span>
              </button>

              <div className="flex flex-col gap-3 p-3.5 border-t border-[var(--color-linen)]">
                <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
                  <span>{PAPER_PRESETS[page.processingConfig.preset].label}</span>
                  <span className="font-mono-meta">
                    {page.imageMetadata.processedWidth}×{page.imageMetadata.processedHeight}
                  </span>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => navigate(`/letters/${letter.id}/pages/${page.id}/edit`)}
                >
                  <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                  <span>Crop &amp; paper finish</span>
                </Button>

                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Move Page ${index + 1} earlier`}
                      disabled={index === 0}
                      onClick={() => void handleMove(index, -1)}
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Move Page ${index + 1} later`}
                      disabled={index === pages.length - 1}
                      onClick={() => void handleMove(index, 1)}
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Replace Page ${index + 1}`}
                      onClick={() => {
                        setReplacingPageId(page.id);
                        replaceInputRef.current?.click();
                      }}
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove Page ${index + 1}`}
                      onClick={() => void handleDeletePage(page.id, index)}
                    >
                      <Trash2 className="h-4 w-4 hover:text-[var(--color-danger)]" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      {pages.length > 0 && (
        <div className="paper-surface rounded-[12px] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--color-ink)]">
              Draft saved automatically
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Envelope packaging, stamps, wax seals, and private share links arrive in Phase 2.
            </p>
          </div>
          <Link
            to="/letters"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[var(--color-linen)] bg-[#fffdf9] px-4 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-parchment)] transition-colors"
          >
            Back to My Letters
          </Link>
        </div>
      )}
    </div>
  );
}
