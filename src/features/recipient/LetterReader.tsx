import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Maximize2,
  Minimize2,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '../../components/Button';
import type { ResolvedDeliveryPayload } from '../../services/deliveryService';

interface LetterReaderProps {
  payload: ResolvedDeliveryPayload;
  onFoldBack: () => void;
}

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.5;
const ZOOM_STEP = 0.25;

export function LetterReader({ payload, onFoldBack }: LetterReaderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLElement | null>>([]);

  const [zoom, setZoom] = useState(1);
  const [currentPage, setCurrentPage] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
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
  }, [payload.letter.pages.length]);

  function scrollToPage(index: number) {
    const clamped = Math.max(0, Math.min(payload.letter.pages.length - 1, index));
    setCurrentPage(clamped);
    pageRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  const pageCount = payload.letter.pageCount;

  return (
    <div
      ref={containerRef}
      className={`space-y-5 ${
        isFullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto bg-[#0c251d] p-4 sm:p-8'
          : 'mx-auto max-w-4xl py-2'
      }`}
    >
      {/* Header metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-medium text-[#fbf4e4]">
            {payload.letter.title || 'Handwritten letter'}
          </h1>
          <p className="mt-0.5 font-mono-meta text-xs text-[#e5c378]">
            {payload.envelope.senderDisplayName
              ? `From ${payload.envelope.senderDisplayName}`
              : 'Private correspondence'}
            {payload.envelope.displayDate ? ` · ${payload.envelope.displayDate}` : ''}
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={onFoldBack}>
          Fold back
        </Button>
      </div>

      {/* Optional delivery note */}
      {payload.envelope.messageNote && (
        <p className="paper-card rounded-[10px] px-4 py-3 text-sm italic text-[#5c4e3c]">
          “{payload.envelope.messageNote}”
        </p>
      )}

      {/* Handwritten pages */}
      <div className="space-y-6 pb-20">
        {payload.letter.pages.map((page, index) => (
          <figure
            key={page.order}
            data-page-index={index}
            ref={(el) => {
              pageRefs.current[index] = el;
            }}
            className="paper-surface rounded-[10px] p-3 sm:p-6 overflow-x-auto"
          >
            <div className="brass-filigree-frame p-2 sm:p-4">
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
            </div>
            <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono-meta text-xs text-[#5c4e3c]">
              <span>
                Page {page.order + 1} of {pageCount}
              </span>
              {payload.letter.allowDownload && (
                <button
                  type="button"
                  onClick={() => void handleDownloadPage(page.url, page.order)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 text-[#1b4b84] hover:underline cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </button>
              )}
            </figcaption>
          </figure>
        ))}
      </div>

      {/* Floating minimalist reading bar */}
      <div
        aria-label="Reading controls"
        className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full border border-[#c49a48]/65 bg-[#0c251d]/95 px-2 py-1.5 text-[#fbf4e4] shadow-xl backdrop-blur-sm"
      >
        {pageCount > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous page"
              disabled={currentPage === 0}
              onClick={() => scrollToPage(currentPage - 1)}
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#194234] disabled:opacity-35 cursor-pointer"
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
              className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#194234] disabled:opacity-35 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="mx-1 h-5 w-px bg-[#c49a48]/35" aria-hidden="true" />
          </>
        )}

        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= MIN_ZOOM}
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#194234] disabled:opacity-35 cursor-pointer"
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
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#194234] disabled:opacity-35 cursor-pointer"
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
        </button>
        {zoom !== 1 && (
          <button
            type="button"
            aria-label="Reset zoom"
            onClick={() => setZoom(1)}
            className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#194234] cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}

        <span className="mx-1 h-5 w-px bg-[#c49a48]/35" aria-hidden="true" />
        <button
          type="button"
          aria-label={isFullscreen ? 'Exit full screen' : 'Full screen reading'}
          onClick={() => void toggleFullscreen()}
          className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-[#194234] cursor-pointer"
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
