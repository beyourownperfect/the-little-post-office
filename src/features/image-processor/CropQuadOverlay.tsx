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
  const imageBoxRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const w = Math.max(1, aspectWidth);
  const h = Math.max(1, aspectHeight);
  const ratio = w / h;

  function toNormalizedPoint(clientX: number, clientY: number) {
    const rect = imageBoxRef.current?.getBoundingClientRect();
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
  const scaleRef = Math.max(w, h);
  const handleRadius = scaleRef * 0.02;
  const hitRadius = scaleRef * 0.075;
  const strokeW = Math.max(2, scaleRef * 0.004);

  return (
    <div
      className="flex w-full items-center justify-center rounded-[10px] bg-[#2a1a10] p-6 sm:p-8 select-none border border-[#c49a48]/35"
      style={{ touchAction: 'none' }}
    >
      {/* Inner box locked strictly to the photo's real aspect ratio (portrait or landscape) */}
      <div
        ref={imageBoxRef}
        className="relative"
        style={{
          width: '100%',
          maxWidth: `min(100%, calc(60dvh * ${ratio.toFixed(4)}))`,
          aspectRatio: `${w} / ${h}`,
        }}
      >
        <img
          src={imageUrl}
          alt="Original handwritten photograph for cropping"
          draggable={false}
          className="block h-full w-full rounded-[2px] shadow-md pointer-events-none"
        />

        {/* overflow-visible ensures corner handles at (0,0)/(1,1) are NEVER sliced in half */}
        <svg
          viewBox={`0 0 ${w} ${h}`}
          className="absolute inset-0 h-full w-full overflow-visible"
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
            fill="rgba(12, 24, 18, 0.52)"
            mask="url(#lpo-crop-mask)"
          />

          {/* Selected paper polygon outline */}
          <polygon
            points={ptsString}
            fill="none"
            stroke="#FAF6EE"
            strokeWidth={strokeW}
            style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))' }}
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
                fill={activeIndex === index ? '#961e26' : '#FBF3E2'}
                stroke={activeIndex === index ? '#F0B95A' : '#961e26'}
                strokeWidth={Math.max(2.5, scaleRef * 0.005)}
                style={{ filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.45))' }}
              />
              <circle
                cx={pt.x * w}
                cy={pt.y * h}
                r={handleRadius * 0.28}
                fill={activeIndex === index ? '#FBF3E2' : '#961e26'}
              />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
