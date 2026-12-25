import { useEffect, useRef } from 'react';
import type { AtmosphereId } from '../domain/envelope';

const ATMOSPHERE_OVERLAYS: Record<AtmosphereId, string> = {
  winter_hearth:
    'radial-gradient(circle at 22% 8%, rgba(240, 185, 90, 0.25), transparent 50%), radial-gradient(circle at 82% 85%, rgba(150, 30, 38, 0.14), transparent 55%)',
  rainy_midnight:
    'radial-gradient(circle at 50% 25%, rgba(255, 204, 112, 0.22), transparent 56%), linear-gradient(180deg, rgba(16, 36, 56, 0.55), transparent 60%)',
  golden_sunday:
    'radial-gradient(circle at 82% 6%, rgba(255, 214, 102, 0.34), transparent 52%), linear-gradient(125deg, rgba(255, 196, 92, 0.16), transparent 62%)',
  monsoon_evening:
    'radial-gradient(circle at 25% 20%, rgba(255, 168, 76, 0.26), transparent 50%), linear-gradient(180deg, rgba(18, 52, 54, 0.5), transparent 65%)',
};

interface Particle {
  x: number;
  y: number;
  s: number;
  v: number;
  a: number;
}

export function AtmosphereMat({
  atmosphere = 'winter_hearth',
  className = '',
}: {
  atmosphere?: AtmosphereId;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      canvas.width = parent?.clientWidth || window.innerWidth;
      canvas.height = parent?.clientHeight || 480;
    };
    resize();
    window.addEventListener('resize', resize);

    const isRain = atmosphere === 'rainy_midnight' || atmosphere === 'monsoon_evening';
    const count = isRain ? 58 : 28;
    const particles: Particle[] = Array.from({ length: count }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      s: 0.7 + Math.random() * 1.6,
      v: 0.55 + Math.random() * 1.15,
      a: 0.14 + Math.random() * 0.42,
    }));

    let rafId = 0;
    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const p of particles) {
        if (isRain) {
          ctx.strokeStyle =
            atmosphere === 'rainy_midnight'
              ? `rgba(200, 224, 248, ${p.a * 0.52})`
              : `rgba(214, 236, 218, ${p.a * 0.42})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - 4, p.y + 15 * p.s);
          ctx.stroke();
          p.x -= 0.75 * p.v;
          p.y += 5.2 * p.v;
          if (p.y > h) {
            p.y = -20;
            p.x = Math.random() * (w + 80);
          }
        } else if (atmosphere === 'golden_sunday') {
          ctx.fillStyle = `rgba(255, 224, 130, ${p.a * 0.65})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.s * 1.3, 0, Math.PI * 2);
          ctx.fill();
          p.x += Math.sin(p.y * 0.02) * 0.3;
          p.y -= 0.32 * p.v;
          if (p.y < -10) p.y = h + 10;
        } else {
          // winter_hearth: soft snow & warm candle motes
          ctx.fillStyle =
            p.a > 0.4
              ? `rgba(240, 185, 90, ${p.a * 0.5})`
              : `rgba(245, 242, 235, ${p.a * 0.55})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.s * 1.1, 0, Math.PI * 2);
          ctx.fill();
          p.x += Math.sin(p.y * 0.028) * 0.28;
          p.y += 0.48 * p.v;
          if (p.y > h) p.y = -10;
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [atmosphere]);

  return (
    <div
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{ background: ATMOSPHERE_OVERLAYS[atmosphere] }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
