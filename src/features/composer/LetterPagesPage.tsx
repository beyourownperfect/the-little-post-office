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
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { SealedNotice } from '../../components/SealedNotice';
import { StatusBadge } from '../../components/StatusBadge';
import { formatLetterTitle, isLetterSealed, type LetterSummary } from '../../domain/letter';
import {
  MAX_PAGES_PER_LETTER,
  MAX_PHOTOS_PER_LETTER,
  movePageByDelta,
  type LetterPageRecord,
} from '../../domain/page';
import { PAPER_PRESETS } from '../../domain/processing';
import { playPaperSelect } from '../../domain/foley';
import { prepareImage } from '../../services/ingestImage';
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
  const [pendingDelete, setPendingDelete] = useState<{ pageId: string; displayIndex: number } | null>(null);
  const [deletingPage, setDeletingPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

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

  const letterPages = pages.filter((p) => (p.kind ?? 'letter_page') === 'letter_page');
  const enclosedPhotos = pages.filter((p) => p.kind === 'photo');

  async function ingestFiles(fileList: FileList | File[], kind: 'letter_page' | 'photo' = 'letter_page') {
    if (!id) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploading(true);
    setError(null);
    const repo = getLetterRepository();
    const errors: string[] = [];
    let currentCount = kind === 'photo' ? enclosedPhotos.length : letterPages.length;
    const maxAllowed = kind === 'photo' ? MAX_PHOTOS_PER_LETTER : MAX_PAGES_PER_LETTER;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]!;
        if (currentCount >= maxAllowed) {
          errors.push(
            kind === 'photo'
              ? `You can tuck up to ${MAX_PHOTOS_PER_LETTER} photographs inside a letter.`
              : `A letter can contain up to ${MAX_PAGES_PER_LETTER} handwritten pages.`,
          );
          break;
        }
        setUploadStatus(
          kind === 'photo'
            ? `Adding photograph ${i + 1} of ${files.length}…`
            : `Preparing page ${i + 1} of ${files.length}…`,
        );

        try {
          const prepared = await prepareImage(file, kind);
          const createdPage = await repo.addPage({ letterId: id, kind, ...prepared });
          setPages((prev) => [...prev, createdPage]);
          currentCount += 1;
          playPaperSelect();
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Could not add "${file.name}".`);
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
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  }

  async function handleSavePhotoMeta(pageId: string, caption: string, photoDate: string) {
    if (!id) return;
    setPages((prev) =>
      prev.map((p) =>
        p.id === pageId ? { ...p, caption: caption || null, photoDate: photoDate || null } : p,
      ),
    );
    await getLetterRepository().updatePageCaption(id, pageId, caption || null, photoDate || null);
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
      const prepared = await prepareImage(file, 'letter_page');
      const updated = await getLetterRepository().replacePage({
        letterId: id,
        pageId: targetPageId,
        ...prepared,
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
    // Photographs share the same numbering, so move within the pages and keep photographs after them
    const reordered = [...movePageByDelta(letterPages, index, delta), ...enclosedPhotos].map((p, idx) => ({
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

  async function executeDeletePage() {
    if (!id || !pendingDelete) return;
    setDeletingPage(true);
    try {
      await getLetterRepository().deletePage(id, pendingDelete.pageId);
      setPages((prev) =>
        prev
          .filter((p) => p.id !== pendingDelete.pageId)
          .map((p, idx) => ({ ...p, pageOrder: idx })),
      );
      setPendingDelete(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove page.');
    } finally {
      setDeletingPage(false);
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
      <div className="py-16 text-center text-sm text-[#d6cbb3]">
        Opening your letter pages…
      </div>
    );
  }

  if (!letter) {
    return (
      <div className="paper-surface mx-auto max-w-md p-8 text-center">
        <p className="text-[var(--color-ink)]">{error ?? 'Letter not found.'}</p>
        <div className="mt-4">
          <Link to="/letters" className="text-sm font-medium text-[var(--color-terracotta)] underline">
            Return to My Letters
          </Link>
        </div>
      </div>
    );
  }

  if (isLetterSealed(letter.status)) return <SealedNotice letterId={letter.id} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/letters"
          className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#e7dcc5] hover:text-[#fffdf7] transition-colors"
        >
          <ArrowLeft className="h-4 w-4 text-[#c49a48]" aria-hidden="true" />
          <span>My letters</span>
        </Link>
        <StatusBadge status={letter.status} />
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-medium text-[#fbf4e4]">
            {formatLetterTitle(letter)}
          </h1>
          <p className="mt-1 text-sm text-[#d6cbb3]">
            Upload your handwritten pages in order. Originals stay completely untouched.
          </p>
        </div>
        <p className="font-semibold text-[13px] text-[#e5c378]">
          {letterPages.length} / {MAX_PAGES_PER_LETTER} pages
          {enclosedPhotos.length > 0 ? ` · ${enclosedPhotos.length} ${enclosedPhotos.length === 1 ? 'photo' : 'photos'}` : ''}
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
        className={`paper-surface p-6 sm:p-8 text-center text-[#1c1b18] ${
          isDraggingOver ? 'outline outline-2 outline-offset-4 outline-[#c89a3f]' : ''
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
            disabled={uploading || letterPages.length >= MAX_PAGES_PER_LETTER}
            onClick={() => cameraInputRef.current?.click()}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Take photo</span>
          </Button>
          <Button
            variant="secondary"
            disabled={uploading || letterPages.length >= MAX_PAGES_PER_LETTER}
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
      {letterPages.length > 0 && (
        <section aria-label="Uploaded pages" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {letterPages.map((page, index) => (
            <article key={page.id} className="paper-card flex flex-col overflow-hidden">
              <button
                type="button"
                onClick={() => navigate(`/letters/${letter.id}/pages/${page.id}/edit`)}
                className="relative aspect-[3/4] w-full bg-[#e6d6b5] overflow-hidden cursor-pointer group"
                aria-label={`Edit Page ${index + 1}`}
              >
                <img
                  src={page.processedUrl}
                  alt={`Handwritten page ${index + 1}`}
                  className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.015]"
                />
                <span className="absolute left-2.5 top-2.5 rounded-full bg-[#2b231d]/85 px-2.5 py-0.5 font-semibold text-[13px] text-[#fffdf9] shadow-sm">
                  Page {index + 1}
                </span>
              </button>

              <div className="flex flex-col gap-3 p-3.5 border-t border-[var(--color-linen)]">
                <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
                  <span>{PAPER_PRESETS[page.processingConfig.preset].label}</span>
                  <span className="font-semibold">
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
                      disabled={index === letterPages.length - 1}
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
                      onClick={() => setPendingDelete({ pageId: page.id, displayIndex: index })}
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

      {/* Enclosed Old Photographs ("Tucked Prints") */}
      <section className="walnut-tray p-4 sm:p-5 space-y-4">
        <div className="baize-mat p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-medium text-[#fbf3e2]">
                Tucked photographs <span className="text-sm font-normal text-[#cfcfc1]">(optional)</span>
              </h2>
              <p className="text-xs text-[#cfcfc1]">
                Old photos are tucked inside as separate matte prints you can flip over — no aging filter applied.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={uploading || enclosedPhotos.length >= MAX_PHOTOS_PER_LETTER}
              onClick={() => photoInputRef.current?.click()}
            >
              <ImagePlus className="h-4 w-4 text-[#961e26]" aria-hidden="true" />
              <span>Add old photo ({enclosedPhotos.length}/{MAX_PHOTOS_PER_LETTER})</span>
            </Button>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              onChange={(e) => e.target.files && void ingestFiles(e.target.files, 'photo')}
            />
          </div>

          {enclosedPhotos.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {enclosedPhotos.map((photo, idx) => (
                <article
                  key={photo.id}
                  className="bg-[#fdfbf7] border border-[#d4c8b4] rounded-[4px] p-2.5 shadow-md space-y-2.5"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#231d18]">
                    <img
                      src={photo.processedUrl}
                      alt={photo.caption || `Enclosed photograph ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <input
                    type="text"
                    maxLength={32}
                    aria-label={`Date or place for photograph ${idx + 1}`}
                    defaultValue={photo.photoDate ?? ''}
                    onBlur={(e) =>
                      void handleSavePhotoMeta(photo.id, photo.caption ?? '', e.target.value)
                    }
                    placeholder="Date / year (e.g., Oct 2019)"
                    className="w-full min-h-[34px] rounded-[6px] border border-[#d4b986] bg-white px-2.5 font-semibold text-[13px] text-[#1c1b18]"
                  />
                  <input
                    type="text"
                    maxLength={140}
                    aria-label={`Back caption for photograph ${idx + 1}`}
                    defaultValue={photo.caption ?? ''}
                    onBlur={(e) =>
                      void handleSavePhotoMeta(photo.id, e.target.value, photo.photoDate ?? '')
                    }
                    placeholder="Note on back of print (optional)"
                    className="w-full min-h-[34px] rounded-[6px] border border-[#d4b986] bg-white px-2.5 text-xs text-[#1c1b18]"
                  />
                  <div className="flex justify-end">
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove photograph ${idx + 1}`}
                      onClick={() => setPendingDelete({ pageId: photo.id, displayIndex: idx })}
                    >
                      <Trash2 className="h-4 w-4 hover:text-[var(--color-danger)]" aria-hidden="true" />
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {letterPages.length > 0 && (
        <div className="paper-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[#1c1b18]">
              Happy with your pages?
            </p>
            <p className="text-xs text-[#5c4e3c]">
              Tuck in keepsakes, fold it, seal it with wax and choose a stamp. Then you get your private link.
            </p>
          </div>
          <Link
            to={`/letters/${letter.id}/envelope`}
            className="inline-flex min-h-[46px] items-center justify-center rounded-full border border-[#c49a48]/55 bg-[#8e1b22] px-5 text-sm font-medium text-[#fff7eb] shadow-sm hover:bg-[#6f1218] transition-colors"
          >
            Pack it on the desk →
          </Link>
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={pendingDelete ? `Remove Page ${pendingDelete.displayIndex + 1}?` : 'Remove page?'}
        description="This removes the page from your letter draft. Remaining pages will renumber automatically."
        confirmLabel="Remove page"
        danger
        busy={deletingPage}
        onConfirm={() => void executeDeletePage()}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
