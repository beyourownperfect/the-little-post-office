import { useEffect, useRef } from 'react';
import { STAMP_LABELS, stampIndex, type StampId } from '../domain/envelope';
import { STAMPS } from '../scenes/stamps.js';

/** One of the desk's stamps as a flat picture, drawn by the same code as the 3D one. */
export function IndianStamp({ id, className }: { id: StampId; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    const draw = () => {
      const target = ref.current;
      const g = target?.getContext('2d');
      const art = STAMPS[stampIndex(id)];
      if (cancelled || !target || !g || !art) return;
      g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, target.width, target.height);
      g.drawImage(art(), 0, 0, target.width, target.height);
    };
    // Waits for the lettering, which is written in Hindi
    if (document.fonts) void document.fonts.load("31px 'Rozha One'", 'मित्रता ₹5').then(draw, draw);
    else draw();
    return () => {
      cancelled = true;
    };
  }, [id]);
  return (
    <canvas
      ref={ref}
      width={192}
      height={234}
      className={className}
      role="img"
      aria-label={`Postage stamp: ${STAMP_LABELS[id]}`}
    />
  );
}
