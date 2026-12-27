import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  Archive,
  BookmarkCheck,
  BookmarkPlus,
  ChevronLeft,
  ChevronRight,
  Download,
  Feather,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  ScrollText,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '../../components/Button';
import { DESK_KEEPSAKES } from '../../domain/envelope';
import {
  playLetterFold,
  playLetterUnfold,
  playPaperSelect,
  playPaperSlide,
  playSoftChime,
  playWaxPress,
} from '../../domain/foley';
import { formatShortDate } from '../../domain/letter';
import { exportArchivalKeepsakeHtml } from '../../domain/keepsakeExport';
import { sendLetterEcho, type ResolvedDeliveryPayload } from '../../services/deliveryService';
import { isKeepsakeSaved, saveToKeepsakeBox } from '../../services/keepsakeService';
import { EnclosedPrintsGallery } from './EnclosedPrintsGallery';

interface LetterReaderProps {
  shareToken?: string;
  payload: ResolvedDeliveryPayload;
  /** Left out when there is no desk to go back to. */
  onFoldBack?: () => void;
  /** Fetches fresh image links. Resolves to null when that was not possible. */
  onRenewImages?: () => Promise<ResolvedDeliveryPayload | null>;
}

/** An image that fails again this soon after a renewal is a real problem, not an expired link. */
const RENEWAL_GRACE_MS = 20_000;

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

/** Delicate open antique brass L-bracket corner mounts matching Canva Concept 1. */
function BrassAlbumCorners() {
  const strokeProps = {
    fill: 'none',
    stroke: '#c89a3f',
    strokeWidth: 2.5,
    strokeLinecap: 'square' as const,
    strokeLinejoin: 'miter' as const,
  };

  return (
    <>
      <svg
        viewBox="0 0 36 36"
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 -left-2 z-20 h-6 w-6 sm:h-9 sm:w-9 drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      >
        <path d="M2 34 V2 H34" {...strokeProps} />
      </svg>
      <svg
        viewBox="0 0 36 36"
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 -right-2 z-20 h-6 w-6 sm:h-9 sm:w-9 drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      >
        <path d="M2 2 H34 V34" {...strokeProps} />
      </svg>
      <svg
        viewBox="0 0 36 36"
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2 -left-2 z-20 h-6 w-6 sm:h-9 sm:w-9 drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      >
        <path d="M2 2 V34 H34" {...strokeProps} />
      </svg>
      <svg
        viewBox="0 0 36 36"
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-2 -right-2 z-20 h-6 w-6 sm:h-9 sm:w-9 drop-shadow-[0_1px_3px_rgba(0,0,0,0.45)]"
      >
        <path d="M2 34 H34 V2" {...strokeProps} />
      </svg>
    </>
  );
}

/**
 * Concept 1 (Brass Album Corners on borderless dark pine desk) +
 * Concept 2 (Botany Manor slim left walnut/leather Herbarium Folio spine).
 */
export function LetterReader({ shareToken, payload, onFoldBack, onRenewImages }: LetterReaderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLElement | null>>([]);

  const [zoom, setZoom] = useState<number>(1);
  const [fitMode, setFitMode] = useState<boolean>(true);
  const [currentPage, setCurrentPage] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewMode, setViewMode] = useState<'scroll' | 'stack'>('scroll');
  const [loupeEnabled, setLoupeEnabled] = useState(false);
  const [loupePos, setLoupePos] = useState<{ x: number; y: number; active: boolean; url: string }>({
    x: 50,
    y: 50,
    active: false,
    url: payload.letter.pages[0]?.url ?? '',
  });
  const [savedInBox, setSavedInBox] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [echoDraft, setEchoDraft] = useState('');
  const [echoSending, setEchoSending] = useState(false);
  const [echoSent, setEchoSent] = useState(Boolean(payload.letter.hasEcho));
  const [echoError, setEchoError] = useState<string | null>(null);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, { stiffness: 200, damping: 32, restDelta: 0.001 });

  useEffect(() => {
    playLetterUnfold();
  }, []);

  useEffect(() => {
    if (!shareToken) return;
    void isKeepsakeSaved(shareToken).then(setSavedInBox);
  }, [shareToken]);

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    if (viewMode !== 'scroll') return;
    const pages = pageRefs.current.filter((el): el is HTMLElement => el !== null);
    if (pages.length <= 1 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0];
        if (top) {
          const idx = Number(top.target.getAttribute('data-page-index'));
          if (!Number.isNaN(idx)) setCurrentPage(idx);
        }
      },
      { threshold: [0.35, 0.65] },
    );

    pages.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [payload.letter.pages.length, viewMode]);

  function scrollToPage(index: number) {
    const clamped = Math.max(0, Math.min(payload.letter.pages.length - 1, index));
    setCurrentPage(clamped);
    playPaperSlide();
    if (viewMode === 'scroll') {
      pageRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement && containerRef.current?.requestFullscreen) {
        await containerRef.current.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  }

  const [imageFault, setImageFault] = useState(false);
  const [imageAttempt, setImageAttempt] = useState(0);
  const renewingRef = useRef(false);
  const lastRenewalRef = useRef(0);

  async function renewImages() {
    if (!onRenewImages || renewingRef.current) return;
    renewingRef.current = true;
    try {
      const fresh = await onRenewImages();
      lastRenewalRef.current = Date.now();
      setImageFault(!fresh);
      if (fresh) setImageAttempt((n) => n + 1);
    } finally {
      renewingRef.current = false;
    }
  }

  function handleImageError(url: string) {
    const isCurrent = [...payload.letter.pages, ...(payload.letter.photos ?? [])].some(
      (image) => image.url === url,
    );
    if (!isCurrent || renewingRef.current) return;
    if (Date.now() - lastRenewalRef.current < RENEWAL_GRACE_MS) {
      setImageFault(true);
      return;
    }
    void renewImages();
  }

  /** Saving a page needs a link that still works, however long the letter has been open. */
  async function currentLetter(): Promise<ResolvedDeliveryPayload['letter']> {
    const expired =
      payload.expiresAt !== null && new Date(payload.expiresAt).getTime() - Date.now() < 15_000;
    if (!expired || !onRenewImages) return payload.letter;
    return (await onRenewImages())?.letter ?? payload.letter;
  }

  async function handleDownloadPage(displayIndex: number) {
    const url = (await currentLetter()).pages[displayIndex]?.url;
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `letter-page-${displayIndex + 1}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  const tuckedIn = (payload.envelope.desk?.keepsakes ?? []).filter((k) => k.id !== 'photo');

  async function handleExportArchive() {
    setExporting(true);
    setNotice(null);
    try {
      const letter = await currentLetter();
      await exportArchivalKeepsakeHtml({
        title: letter.title,
        senderName: payload.envelope.senderDisplayName,
        recipientName: payload.envelope.recipientDisplayName,
        displayDate: payload.envelope.displayDate,
        messageNote: payload.envelope.messageNote,
        tuckedIn: tuckedIn.map((k) => DESK_KEEPSAKES[k.id]),
        eventTag: payload.envelope.eventTag,
        psNote: payload.envelope.psNote,
        pageUrls: letter.pages.map((p) => p.url),
        photos: letter.photos?.map((ph) => ({
          url: ph.url,
          caption: ph.caption,
          photoDate: ph.photoDate,
        })),
      });
      playSoftChime();
      setNotice('Saved offline archival keepsake file (.html).');
    } catch {
      setNotice('Could not build offline backup — try downloading individual pages.');
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveToBox() {
    if (!shareToken) return;
    await saveToKeepsakeBox({
      shareToken,
      senderDisplayName: payload.envelope.senderDisplayName,
      title: payload.letter.title,
      eventTag: payload.envelope.eventTag,
      displayDate: payload.envelope.displayDate,
    });
    setSavedInBox(true);
    playSoftChime();
    setNotice('Tucked safely into your Keepsake Box.');
  }

  async function handleSendEcho() {
    if (!shareToken || !echoDraft.trim() || echoSending || echoSent) return;
    setEchoSending(true);
    setEchoError(null);
    const res = await sendLetterEcho(shareToken, echoDraft);
    setEchoSending(false);
    if (res.ok) {
      playWaxPress();
      setEchoSent(true);
      setEchoDraft('');
    } else {
      setEchoError(res.error);
    }
  }

  function handleLoupeMove(url: string, e: PointerEvent<HTMLDivElement>) {
    if (!loupeEnabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setLoupePos({ x, y, active: true, url });
  }

  const pageCount = payload.letter.pageCount;
  const visiblePages =
    viewMode === 'stack'
      ? [payload.letter.pages[currentPage] ?? payload.letter.pages[0]!]
      : payload.letter.pages;

  return (
    <div
      ref={containerRef}
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[#1c0f07] p-4 sm:p-8'
          : 'mx-auto max-w-5xl py-1'
      }`}
    >
      {/* Whisper-thin burnished brass reading progress hairline (multi-page) */}
      {pageCount > 1 && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
          className="fixed left-0 right-0 top-0 z-50 h-[2.5px] bg-[#c89a3f]"
        />
      )}

      {/* Herbarium Folio Spread: Slim left walnut spine + borderless letter desk */}
      <div className="grid gap-6 lg:grid-cols-[216px_minmax(0,1fr)] lg:items-start">
        {/* Left Walnut Folio Spine (Canva Concept 2 — Botany Manor field journal catalog) */}
        <aside className="walnut-tray px-5 py-5 space-y-4 lg:sticky lg:top-6">
          <div className="space-y-3 border-b border-[#c89a3f]/30 pb-4">
            {payload.envelope.displayDate && (
              <div>
                <p className="font-semibold text-[13px] text-[#d9b569]">
                  Postmark
                </p>
                <p className="mt-0.5 font-serif-display text-lg leading-snug text-[#fbf3e2]">
                  {formatShortDate(`${payload.envelope.displayDate}T12:00:00`) || payload.envelope.displayDate}
                </p>
              </div>
            )}
            {payload.envelope.eventTag && (
              <span className="inline-block rounded-[3px] border border-[#c89a3f]/55 px-2 py-0.5 font-semibold text-[13px] text-[#f0b95a]">
                {payload.envelope.eventTag}
              </span>
            )}
            <div className="border-t border-[#c89a3f]/25 pt-3">
              <p className="font-semibold text-[13px] text-[#d9b569]">
                From
              </p>
              <p className="mt-0.5 font-serif-display text-lg leading-snug text-[#fbf3e2]">
                {payload.envelope.senderDisplayName || 'Private post'}
              </p>
            </div>
            {payload.letter.title && (
              <p className="font-serif-display text-sm italic leading-snug text-[#efe2c7]/90">
                {payload.letter.title}
              </p>
            )}
            {payload.envelope.messageNote && (
              <p className="text-xs italic leading-relaxed text-[#e4d5ba]">
                “{payload.envelope.messageNote}”
              </p>
            )}
          </div>

          {tuckedIn.length > 0 && (
            <div className="border-b border-[#c89a3f]/30 pb-4 space-y-1">
              <p className="font-semibold text-[13px] text-[#d9b569]">
                Tucked inside
              </p>
              {tuckedIn.map((k) => (
                <p key={k.id} className="text-sm text-[#f5ebd6]">
                  {DESK_KEEPSAKES[k.id]}
                </p>
              ))}
            </div>
          )}

          {/* Quiet ghost links with solid brass dots (matching Canva Concept 2) */}
          <div className="flex flex-wrap lg:flex-col gap-1">
            {payload.letter.allowDownload && payload.letter.pages[0] && (
              <button
                type="button"
                onClick={() => void handleDownloadPage(currentPage)}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full px-1.5 text-sm text-[#f5ebd6] hover:text-[#f0b95a] transition cursor-pointer"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#c89a3f]" aria-hidden="true" />
                <span>Download letter</span>
              </button>
            )}
            {pageCount > 1 && (
              <button
                type="button"
                onClick={() => {
                  playPaperSelect();
                  setViewMode((m) => (m === 'scroll' ? 'stack' : 'scroll'));
                }}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full px-1.5 text-sm text-[#f5ebd6] hover:text-[#f0b95a] transition cursor-pointer"
              >
                {viewMode === 'scroll' ? (
                  <Layers className="h-3.5 w-3.5 shrink-0 text-[#c89a3f]" aria-hidden="true" />
                ) : (
                  <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#c89a3f]" aria-hidden="true" />
                )}
                <span>{viewMode === 'scroll' ? 'Stack view' : 'Scroll view'}</span>
              </button>
            )}
            {onFoldBack && (
              <button
                type="button"
                onClick={() => {
                  playLetterFold();
                  onFoldBack();
                }}
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-full px-1.5 text-sm text-[#f5ebd6] hover:text-[#f0b95a] transition cursor-pointer"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#c89a3f]" aria-hidden="true" />
                <span>Back to the desk</span>
              </button>
            )}
          </div>
        </aside>

        {/* Right Borderless Reading Desk (Concept 1 — Real letter floating with brass photo corners!) */}
        <div className="space-y-8 min-w-0">
          {notice && (
            <p
              role="status"
              className="rounded-[8px] border border-[#c89a3f]/45 bg-[#1c0f07]/85 px-4 py-2 text-center text-xs text-[#f0b95a]"
            >
              {notice}
            </p>
          )}

          {imageFault && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-center gap-3 rounded-[8px] border border-[#c89a3f]/45 bg-[#1c0f07]/85 px-4 py-2 text-sm text-[#fbf3e2]"
            >
              <span>Part of the letter didn&apos;t load. Check your connection.</span>
              <Button variant="secondary" size="sm" onClick={() => void renewImages()}>
                Try again
              </Button>
            </div>
          )}

          {/* Handwritten letter sheets — zero boxy cream wrapper around them! */}
          <div className="space-y-10">
            {visiblePages.map((page, idx) => {
              const trueIndex = viewMode === 'stack' ? currentPage : idx;
              return (
                <figure
                  key={page.order}
                  data-page-index={trueIndex}
                  ref={(el) => {
                    pageRefs.current[trueIndex] = el;
                  }}
                  className="space-y-4"
                >
                  <div className="overflow-x-auto p-4 text-center">
                    <div
                      onPointerMove={(e) => handleLoupeMove(page.url, e)}
                      onPointerLeave={() => setLoupePos((p) => ({ ...p, active: false }))}
                      className={`relative mx-auto ${fitMode ? 'inline-block' : 'block'} ${
                        loupeEnabled ? 'cursor-none touch-none' : ''
                      }`}
                      style={
                        fitMode
                          ? undefined
                          : { width: `${Math.round(zoom * 100)}%` }
                      }
                    >
                      <BrassAlbumCorners />

                      <img
                        key={imageAttempt}
                        src={page.url}
                        onError={() => handleImageError(page.url)}
                        alt={`Handwritten letter page ${trueIndex + 1}`}
                        onDoubleClick={() => {
                          playPaperSelect();
                          if (fitMode) {
                            setFitMode(false);
                            setZoom(1.5);
                          } else {
                            setFitMode(true);
                            setZoom(1);
                          }
                        }}
                        className={
                          fitMode
                            ? 'block max-h-[calc(100dvh-250px)] w-auto max-w-full object-contain rounded-[2px] shadow-[0_26px_54px_rgba(0,0,0,0.58)] transition-all duration-200 cursor-zoom-in'
                            : 'block h-auto w-full rounded-[2px] shadow-[0_26px_54px_rgba(0,0,0,0.58)] transition-all duration-200 cursor-zoom-out'
                        }
                      />

                      {/* Assemble with Care optical 2x brass magnifying loupe */}
                      {loupeEnabled && loupePos.active && loupePos.url === page.url && (
                        <motion.div
                          initial={{ scale: 0.82, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.14 }}
                          aria-hidden="true"
                          className="pointer-events-none absolute z-30 h-36 w-36 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#c89a3f] shadow-[0_12px_28px_rgba(0,0,0,0.45),inset_0_0_12px_rgba(255,244,210,0.3)]"
                          style={{
                            left: `${loupePos.x}%`,
                            top: `${loupePos.y}%`,
                            backgroundImage: `url(${page.url})`,
                            backgroundRepeat: 'no-repeat',
                            backgroundSize: '230%',
                            backgroundPosition: `${loupePos.x}% ${loupePos.y}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>

                  <figcaption className="flex items-center justify-center gap-4 font-semibold text-[13px] text-[#cfcfc1]">
                    <span>
                      Page {trueIndex + 1} of {pageCount}
                    </span>
                    {payload.letter.allowDownload && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadPage(trueIndex)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-[#f0b95a] hover:underline cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download</span>
                      </button>
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>

          {/* Postscriptum (P.S.) slip — always rests AFTER the handwritten letter */}
          {payload.envelope.psNote && (
            <aside
              aria-label="Postscript note"
              className="paper-card mx-auto max-w-xl -rotate-1 border border-dashed border-[#961e26]/55 px-5 py-4 shadow-xl"
            >
              <p className="font-semibold text-[13px] text-[#961e26]">
                P.S.
              </p>
              <p className="mt-1 font-serif-display text-base sm:text-lg leading-relaxed text-[#1c1b18]">
                {payload.envelope.psNote}
              </p>
            </aside>
          )}

          {/* Tucked Old Photographs (separate matte prints with 3D flip captions) */}
          {payload.letter.photos && payload.letter.photos.length > 0 && (
            <EnclosedPrintsGallery
              key={imageAttempt}
              photos={payload.letter.photos}
              onImageError={handleImageError}
            />
          )}

          {/* Keepsake Treasury, Optional One-Shot Echo & Backup Footer */}
          <div className="walnut-tray p-4 sm:p-5 mb-28">
            <div className="baize-mat p-4 sm:p-5 text-center space-y-4">
              {shareToken && payload.envelope.allowEcho !== false && (
                <div className="mx-auto max-w-md border-b border-[#c89a3f]/30 pb-4 space-y-2.5 text-left">
                  {echoSent ? (
                    <p className="text-center font-semibold text-[13px] text-[#e5c378]">
                      Your note back was sent.
                    </p>
                  ) : (
                    <>
                      <label
                        htmlFor="recipient-echo"
                        className="block font-semibold text-[13px] text-[#e5c378]"
                      >
                        Leave a line back{' '}
                        <span className="normal-case tracking-normal text-[#cfcfc1]">
                          (optional, sent once)
                        </span>
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="recipient-echo"
                          type="text"
                          maxLength={160}
                          value={echoDraft}
                          onChange={(e) => setEchoDraft(e.target.value)}
                          placeholder="Short note to the sender"
                          className="flex-1 min-h-[42px] rounded-[8px] border border-[#c89a3f]/65 bg-[#fbf3e2] px-3 text-sm text-[#1c1b18]"
                        />
                        <Button
                          size="sm"
                          disabled={echoSending || !echoDraft.trim()}
                          onClick={() => void handleSendEcho()}
                        >
                          {echoSending ? 'Sending…' : 'Send once'}
                        </Button>
                      </div>
                      {echoError && (
                        <p role="alert" className="text-xs text-[#f6b8ba]">
                          {echoError}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              <p className="font-serif-display text-lg text-[#fbf3e2]">
                Some letters deserve to be kept.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {shareToken && (
                  <Button
                    variant={savedInBox ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={() => void handleSaveToBox()}
                  >
                    {savedInBox ? (
                      <BookmarkCheck className="h-4 w-4 text-[#1e5640]" aria-hidden="true" />
                    ) : (
                      <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{savedInBox ? 'Saved in Keepsake Box' : 'Keep in my Keepsake Box'}</span>
                  </Button>
                )}
                {payload.letter.allowDownload && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={exporting}
                    onClick={() => void handleExportArchive()}
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    <span>{exporting ? 'Preparing archive…' : 'Save offline backup (.html)'}</span>
                  </Button>
                )}
                <Link
                  to="/letters/new"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#c89a3f]/65 bg-[#1c0f07] px-3.5 text-sm font-medium text-[#fbf3e2] hover:bg-[#4a2c18]"
                >
                  <Feather className="h-4 w-4 text-[#f0b95a]" aria-hidden="true" />
                  <span>Write a letter back</span>
                </Link>
              </div>
              {savedInBox && (
                <p className="text-xs text-[#cfcfc1]">
                  View it anytime inside your{' '}
                  <Link to="/box" className="text-[#f0b95a] underline">
                    Keepsake Box
                  </Link>
                  .
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Compact floating brass reading controls */}
      <div
        aria-label="Reading controls"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#c89a3f]/70 bg-[#1c0f07]/95 px-2 py-1.5 text-[#fbf3e2] shadow-xl backdrop-blur-sm"
      >
        {pageCount > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => scrollToPage(currentPage - 1)}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#4a2c18] disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-1 font-semibold text-[13px] text-[#e5c378] whitespace-nowrap">
              {currentPage + 1}/{pageCount}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={currentPage >= pageCount - 1}
              onClick={() => scrollToPage(currentPage + 1)}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#4a2c18] disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="mx-1 h-5 w-px bg-[#c89a3f]/35" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          aria-label="Zoom out"
          disabled={!fitMode && zoom <= MIN_ZOOM}
          onClick={() => {
            playPaperSelect();
            if (fitMode) {
              setFitMode(false);
              setZoom(MIN_ZOOM);
            } else {
              setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))));
            }
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#4a2c18] disabled:opacity-35 cursor-pointer"
        >
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Fit entire page"
          onClick={() => {
            playPaperSelect();
            setFitMode(true);
            setZoom(1);
          }}
          className="min-w-[46px] text-center font-semibold text-[13px] hover:text-[#f0b95a] cursor-pointer"
        >
          {fitMode ? 'Fit' : `${Math.round(zoom * 100)}%`}
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={!fitMode && zoom >= MAX_ZOOM}
          onClick={() => {
            playPaperSelect();
            if (fitMode) {
              setFitMode(false);
              setZoom(1.25);
            } else {
              setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))));
            }
          }}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#4a2c18] disabled:opacity-35 cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </button>
        {!fitMode && (
          <button
            type="button"
            aria-label="Reset zoom"
            onClick={() => {
              playPaperSelect();
              setFitMode(true);
              setZoom(1);
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#4a2c18] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          aria-label={loupeEnabled ? 'Hide magnifying loupe' : 'Use magnifying loupe'}
          onClick={() => setLoupeEnabled((v) => !v)}
          className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
            loupeEnabled ? 'bg-[#c89a3f] text-[#1c1408]' : 'hover:bg-[#4a2c18]'
          }`}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <span className="mx-1 h-5 w-px bg-[#c89a3f]/35" aria-hidden="true" />
        <button
          type="button"
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen reading'}
          onClick={() => void toggleFullscreen()}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#4a2c18] cursor-pointer"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
