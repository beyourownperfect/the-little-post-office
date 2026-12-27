import { useState } from 'react';
import { motion } from 'motion/react';
import { RotateCw, X } from 'lucide-react';
import { playPhotoFlip } from '../../domain/foley';
import type { EnclosedPhotoPayload } from '../../services/deliveryService';

interface EnclosedPrintsGalleryProps {
  photos: EnclosedPhotoPayload[];
  onImageError?: (url: string) => void;
}

const PRINT_TILTS = [-2.4, 1.8, -1.2, 2.6, -2.0, 1.4] as const;

/**
 * Tactile stack of matte-bordered old photographs tucked inside the envelope
 * alongside the letter. Tap any print to enlarge it; tap Flip to turn it over
 * in 3D and read the sender's caption & date on the back.
 */
export function EnclosedPrintsGallery({ photos, onImageError }: EnclosedPrintsGalleryProps) {
  const [selected, setSelected] = useState<EnclosedPhotoPayload | null>(null);
  const [flipped, setFlipped] = useState(false);

  if (photos.length === 0) return null;

  function openPrint(photo: EnclosedPhotoPayload) {
    playPhotoFlip();
    setFlipped(false);
    setSelected(photo);
  }

  function closePrint() {
    playPhotoFlip();
    setSelected(null);
    setFlipped(false);
  }

  function toggleFlip() {
    playPhotoFlip();
    setFlipped((f) => !f);
  }

  return (
    <section
      aria-label="Enclosed photographs"
      className="walnut-tray p-4 sm:p-5 space-y-3"
    >
      <div className="baize-mat p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-[13px] text-[#e5c378]">
            Tucked photographs · {photos.length}
          </h2>
          <span className="text-[11px] text-[#cfcfc1]">
            Tap a print to view or flip it over
          </span>
        </div>

        <div className="grid gap-5 grid-cols-2 sm:grid-cols-3 pt-1">
          {photos.map((photo, idx) => {
            const tilt = PRINT_TILTS[idx % PRINT_TILTS.length] ?? 0;
            return (
              <motion.button
                key={`${photo.order}-${photo.url}`}
                type="button"
                whileHover={{ rotate: 0, y: -5, scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                initial={{ rotate: tilt, opacity: 0.9 }}
                animate={{ rotate: tilt, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                onClick={() => openPrint(photo)}
                className="group relative bg-[#fdfbf7] p-2 pb-5 sm:p-2.5 sm:pb-6 shadow-[0_14px_26px_rgba(0,0,0,0.42)] border border-[#d6cab3] rounded-[2px] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#f0b95a]"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#231d18]">
                  <img
                    src={photo.url}
                    onError={() => onImageError?.(photo.url)}
                    alt={photo.caption || `Enclosed photograph ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </div>
                {(photo.photoDate || photo.caption) && (
                  <p className="mt-2 truncate font-semibold text-[13px] text-[#5c4e3c]">
                    {photo.photoDate || photo.caption}
                  </p>
                )}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Enlarged 3D Flip Print Modal */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enclosed photograph viewer"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#140a04]/86 p-4 backdrop-blur-[3px]"
          onClick={closePrint}
        >
          <div
            className="w-full max-w-lg space-y-4"
            onClick={(e) => e.stopPropagation()}
            style={{ perspective: '1200px' }}
          >
            <div className="flex items-center justify-between text-[#fbf3e2]">
              <span className="font-semibold text-[13px] text-[#e5c378]">
                {flipped ? 'Back of print' : selected.photoDate || 'Enclosed print'}
              </span>
              <button
                type="button"
                aria-label="Close photograph"
                onClick={closePrint}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#c89a3f]/55 bg-[#1c0f07] text-[#fbf3e2] hover:bg-[#4a2c18] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <motion.div
              animate={{ rotateY: flipped ? 180 : 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 24 }}
              onClick={toggleFlip}
              className="relative w-full cursor-pointer"
              style={{ transformStyle: 'preserve-3d', minHeight: '320px' }}
            >
              {/* Front of Print */}
              <div
                className="bg-[#fdfbf7] p-3 pb-7 border border-[#d6cab3] rounded-[3px] shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
                style={{ backfaceVisibility: 'hidden' }}
              >
                <img
                  src={selected.url}
                  onError={() => onImageError?.(selected.url)}
                  alt={selected.caption || 'Enclosed photograph'}
                  className="mx-auto block max-h-[60dvh] w-auto max-w-full object-contain"
                />
                {selected.photoDate && (
                  <p className="mt-3 text-center font-semibold text-[13px] text-[#5c4e3c]">
                    {selected.photoDate}
                  </p>
                )}
              </div>

              {/* Back of Print (handwritten/typewriter caption) */}
              <div
                className="absolute inset-0 flex flex-col items-center justify-center rounded-[3px] border border-[#d4c4a4] bg-[#f4ebd8] p-8 text-center shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
                style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
              >
                <div className="flex h-full w-full flex-col items-center justify-center p-6 space-y-3">
                  {selected.photoDate && (
                    <p className="font-semibold text-[13px] text-[#961e26]">
                      {selected.photoDate}
                    </p>
                  )}
                  <p className="font-serif-display text-xl leading-relaxed text-[#1c1b18]">
                    {selected.caption || 'No note written on the back.'}
                  </p>
                  <p className="pt-2 font-semibold text-[13px] text-[#78532c]">
                    Tap to turn it back over
                  </p>
                </div>
              </div>
            </motion.div>

            <div className="flex justify-center">
              <button
                type="button"
                onClick={toggleFlip}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#c89a3f]/75 bg-[#fbf3e2] px-5 text-sm font-medium text-[#1c1b18] shadow-md hover:bg-[#eedfbe] cursor-pointer"
              >
                <RotateCw className="h-4 w-4 text-[#961e26]" aria-hidden="true" />
                <span>{flipped ? 'Show front' : 'Flip print'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
