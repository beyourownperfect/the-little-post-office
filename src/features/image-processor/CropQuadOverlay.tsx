import { useRef, useState, type PointerEvent } from 'react';
import { clampPoint, type CropQuad } from '../../domain/processing';

interface CropQuadOverlayProps {
  imageUrl: string;
  quad: CropQuad;
  aspectWidth: number;
  aspectHeight: number;
  onChange: (next: CropQuad) => void;
  onCommit: (next: CropQuad) => void;
}

const CORNER_LABELS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'] as const;

export function CropQuadOverlay({
  imageUrl,
  quad,
  aspectWidth,
  aspectHeight,
  onChange,
  onCommit,
}: CropQuadOverlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const w = Math.max(1, aspectWidth);
  const h = Math.max(1, aspectHeight);

  function toNormalizedPoint(clientX: number, clientY: number) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return clampPoint({
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    });
  }

  function handlePointerDown(index: number, e: PointerEvent<SVGGElement>) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveIndex(index);
  }

  function handlePointerMove(index: number, e: PointerEvent<SVGGElement>) {
    if (activeIndex !== index) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    const next: CropQuad = [quad[0], quad[1], quad[2], quad[3]];
    next[index] = pt;
    onChange(next);
  }

  function handlePointerUp(index: number, e: PointerEvent<SVGGElement>) {
    if (activeIndex !== index) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setActiveIndex(null);
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    const next: CropQuad = [quad[0], quad[1], quad[2], quad[3]];
    next[index] = pt;
    onCommit(next);
  }

  function handleKeyMove(index: number, dx: number, dy: number) {
    const current = quad[index]!;
    const next: CropQuad = [quad[0], quad[1], quad[2], quad[3]];
    next[index] = clampPoint({ x: current.x + dx, y: current.y + dy });
    onChange(next);
    onCommit(next);
  }

  const ptsString = quad.map((p) => `${p.x * w},${p.y * h}`).join(' ');
  const handleRadius = Math.max(w, h) * 0.022;
  const hitRadius = Math.max(w, h) * 0.065;

  return (
    <div
      ref={containerRef}
      className="relative mx-auto w-full select-none overflow-hidden rounded-[8px] bg-[#231d18]"
      style={{ aspectRatio: `${w} / ${h}`, maxHeight: '68dvh', touchAction: 'none' }}
    >
      <img
        src={imageUrl}
        alt="Original handwritten photograph for cropping"
        draggable={false}
        className="h-full w-full object-fill pointer-events-none"
      />

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="absolute inset-0 h-full w-full"
        aria-label="Paper boundary crop handles"
      >
        <defs>
          <mask id="lpo-crop-mask">
            <rect x="0" y="0" width={w} height={h} fill="white" />
            <polygon points={ptsString} fill="black" />
          </mask>
        </defs>

        {/* Subtle dim outside the selected sheet */}
        <rect
          x="0"
          y="0"
          width={w}
          height={h}
          fill="rgba(26, 20, 15, 0.48)"
          mask="url(#lpo-crop-mask)"
        />

        {/* Selected paper polygon outline */}
        <polygon
          points={ptsString}
          fill="none"
          stroke="#FAF6EE"
          strokeWidth={Math.max(2, Math.max(w, h) * 0.004)}
        />

        {quad.map((pt, index) => (
          <g
            key={CORNER_LABELS[index]}
            role="slider"
            tabIndex={0}
            aria-label={`${CORNER_LABELS[index]} corner`}
            aria-valuetext={`${Math.round(pt.x * 100)}%, ${Math.round(pt.y * 100)}%`}
            className="cursor-grab active:cursor-grabbing outline-none"
            onPointerDown={(e) => handlePointerDown(index, e)}
            onPointerMove={(e) => handlePointerMove(index, e)}
            onPointerUp={(e) => handlePointerUp(index, e)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 0.04 : 0.01;
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handleKeyMove(index, -step, 0);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleKeyMove(index, step, 0);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                handleKeyMove(index, 0, -step);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                handleKeyMove(index, 0, step);
              }
            }}
          >
            <circle cx={pt.x * w} cy={pt.y * h} r={hitRadius} fill="transparent" />
            <circle
              cx={pt.x * w}
              cy={pt.y * h}
              r={handleRadius}
              fill={activeIndex === index ? '#A9503B' : '#FAF6EE'}
              stroke="#A9503B"
              strokeWidth={Math.max(2, Math.max(w, h) * 0.005)}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
