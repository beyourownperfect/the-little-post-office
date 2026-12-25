import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router-dom';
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
import { KeepsakeEmblem } from '../../components/KeepsakeEmblem';
import { KEEPSAKES } from '../../domain/envelope';
import { exportArchivalKeepsakeHtml } from '../../domain/keepsakeExport';
import { playPaperSlide, playSoftChime, playWaxPress } from '../../domain/foley';
import { sendLetterEcho, type ResolvedDeliveryPayload } from '../../services/deliveryService';
import { isKeepsakeSaved, saveToKeepsakeBox } from '../../services/keepsakeService';

interface LetterReaderProps {
  shareToken?: string;
  payload: ResolvedDeliveryPayload;
  onFoldBack: () => void;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

export function LetterReader({ shareToken, payload, onFoldBack }: LetterReaderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLElement | null>>([]);

  const [zoom, setZoom] = useState(1);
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

  async function handleDownloadPage(url: string, pageOrder: number) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      const ext = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/png' ? 'png' : 'webp';
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `letter-page-${pageOrder + 1}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleExportArchive() {
    setExporting(true);
    setNotice(null);
    try {
      await exportArchivalKeepsakeHtml({
        title: payload.letter.title,
        senderName: payload.envelope.senderDisplayName,
        recipientName: payload.envelope.recipientDisplayName,
        displayDate: payload.envelope.displayDate,
        messageNote: payload.envelope.messageNote,
        keepsake: payload.envelope.keepsake,
        keepsakeNote: payload.envelope.keepsakeNote,
        eventTag: payload.envelope.eventTag,
        psNote: payload.envelope.psNote,
        pageUrls: payload.letter.pages.map((p) => p.url),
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
      envelopeTheme: payload.envelope.envelopeTheme,
      sealTheme: payload.envelope.sealTheme,
      keepsake: payload.envelope.keepsake,
      keepsakeNote: payload.envelope.keepsakeNote,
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
  const keepsakeMeta = KEEPSAKES[payload.envelope.keepsake];

  return (
    <div
      ref={containerRef}
      className={`space-y-5 ${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[#0e261d] p-4 sm:p-8'
          : 'mx-auto max-w-4xl py-2'
      }`}
    >
      {/* Header metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-medium text-[#fbf3e2]">
            {payload.letter.title || 'Handwritten letter'}
          </h1>
          <p className="mt-0.5 font-mono-meta text-xs text-[#e5c378]">
            {payload.envelope.senderDisplayName
              ? `From ${payload.envelope.senderDisplayName}`
              : 'Private correspondence'}
            {payload.envelope.displayDate ? ` · ${payload.envelope.displayDate}` : ''}
            {payload.envelope.eventTag ? ` · ${payload.envelope.eventTag}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pageCount > 1 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setViewMode((m) => (m === 'scroll' ? 'stack' : 'scroll'))}
            >
              {viewMode === 'scroll' ? (
                <Layers className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ScrollText className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{viewMode === 'scroll' ? 'Stack view' : 'Scroll view'}</span>
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onFoldBack}>
            Fold back
          </Button>
        </div>
      </div>

      {/* Optional delivery note & tucked keepsake banner */}
      {(payload.envelope.messageNote || payload.envelope.keepsake !== 'none' || payload.envelope.psNote) && (
        <div className="paper-card flex flex-wrap items-center justify-between gap-3 rounded-[10px] px-4 py-3">
          <div className="space-y-1">
            {payload.envelope.messageNote && (
              <p className="text-sm italic text-[#5c4e3c]">“{payload.envelope.messageNote}”</p>
            )}
            {payload.envelope.psNote && (
              <p className="text-xs text-[#1c1b18]">
                <span className="font-mono-meta font-bold text-[#961e26]">P.S. </span>
                {payload.envelope.psNote}
              </p>
            )}
          </div>
          {payload.envelope.keepsake !== 'none' && (
            <div className="flex items-center gap-2 rounded-full border border-[#d4b986] bg-[#fbf3e2] px-3 py-1">
              <KeepsakeEmblem id={payload.envelope.keepsake} size={28} />
              <div className="leading-tight">
                <span className="block font-mono-meta text-[11px] text-[#78532c]">
                  {keepsakeMeta.label}
                </span>
                {payload.envelope.keepsakeNote && (
                  <span className="block text-[11px] italic text-[#5c4e3c]">
                    “{payload.envelope.keepsakeNote}”
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {notice && (
        <p role="status" className="rounded-[8px] border border-[#c89a3f]/50 bg-[#0e261d]/85 px-4 py-2 text-center text-xs text-[#f0b95a]">
          {notice}
        </p>
      )}

      {/* Handwritten pages */}
      <div className="space-y-6 pb-8">
        {visiblePages.map((page, idx) => {
          const trueIndex = viewMode === 'stack' ? currentPage : idx;
          return (
            <figure
              key={page.order}
              data-page-index={trueIndex}
              ref={(el) => {
                pageRefs.current[trueIndex] = el;
              }}
              className="paper-surface rounded-[10px] p-3 sm:p-6 overflow-x-auto"
            >
              <div
                onPointerMove={(e) => handleLoupeMove(page.url, e)}
                onPointerLeave={() => setLoupePos((p) => ({ ...p, active: false }))}
                className={`brass-filigree-frame relative p-2 sm:p-4 ${
                  loupeEnabled ? 'cursor-none' : ''
                }`}
              >
                <img
                  src={page.url}
                  alt={`Handwritten letter page ${page.order + 1}`}
                  onDoubleClick={() => setZoom((z) => (z > 1.05 ? 1 : 1.75))}
                  className="mx-auto block h-auto rounded-[2px] shadow-sm transition-all duration-200 cursor-zoom-in"
                  style={{
                    width: `${Math.round(zoom * 100)}%`,
                    maxWidth: zoom > 1 ? 'none' : '100%',
                  }}
                />

                {/* Assemble with Care optical 2x brass magnifying loupe */}
                {loupeEnabled && loupePos.active && loupePos.url === page.url && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute h-36 w-36 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#c89a3f] shadow-[0_12px_28px_rgba(0,0,0,0.45),inset_0_0_12px_rgba(255,244,210,0.3)]"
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

              <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono-meta text-xs text-[#5c4e3c]">
                <span>
                  Page {page.order + 1} of {pageCount}
                </span>
                {payload.letter.allowDownload && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadPage(page.url, page.order)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-[#1e3e6e] hover:underline cursor-pointer"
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

      {/* Keepsake Treasury, Optional One-Shot Echo & Backup Footer */}
      <div className="walnut-tray rounded-[14px] p-4 sm:p-5 mb-20">
        <div className="baize-mat rounded-[10px] p-4 sm:p-5 text-center space-y-4">
          {shareToken && payload.envelope.allowEcho !== false && (
            <div className="mx-auto max-w-md border-b border-[#c89a3f]/30 pb-4 space-y-2.5 text-left">
              {echoSent ? (
                <p className="text-center font-mono-meta text-xs text-[#e5c378]">
                  Your note back was sent.
                </p>
              ) : (
                <>
                  <label htmlFor="recipient-echo" className="block font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[#e5c378]">
                    Leave a line back <span className="normal-case tracking-normal text-[#cfcfc1]">(optional, sent once)</span>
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
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#c89a3f]/65 bg-[#0e261d] px-3.5 text-sm font-medium text-[#fbf3e2] hover:bg-[#194234]"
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

      {/* Floating minimalist reading bar */}
      <div
        aria-label="Reading controls"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#c89a3f]/70 bg-[#0e261d]/95 px-2 py-1.5 text-[#fbf3e2] shadow-xl backdrop-blur-sm"
      >
        {pageCount > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => scrollToPage(currentPage - 1)}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#1d4737] disabled:opacity-35 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-1 font-mono-meta text-xs text-[#e5c378] whitespace-nowrap">
              {currentPage + 1}/{pageCount}
            </span>
            <button
              type="button"
              aria-label="Next page"
              disabled={currentPage >= pageCount - 1}
              onClick={() => scrollToPage(currentPage + 1)}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#1d4737] disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="mx-1 h-5 w-px bg-[#c89a3f]/35" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#1d4737] disabled:opacity-35 cursor-pointer"
        >
          <ZoomOut className="h-4 w-4" aria-hidden="true" />
        </button>
        <span className="w-11 text-center font-mono-meta text-xs">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#1d4737] disabled:opacity-35 cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </button>
        {zoom !== 1 && (
          <button
            type="button"
            aria-label="Reset zoom"
            onClick={() => setZoom(1)}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#1d4737] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          aria-label={loupeEnabled ? 'Hide magnifying loupe' : 'Use magnifying loupe'}
          onClick={() => setLoupeEnabled((v) => !v)}
          className={`flex h-10 w-10 items-center justify-center rounded-full cursor-pointer ${
            loupeEnabled ? 'bg-[#c89a3f] text-[#1c1408]' : 'hover:bg-[#1d4737]'
          }`}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <span className="mx-1 h-5 w-px bg-[#c89a3f]/35" aria-hidden="true" />
        <button
          type="button"
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen reading'}
          onClick={() => void toggleFullscreen()}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#1d4737] cursor-pointer"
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
