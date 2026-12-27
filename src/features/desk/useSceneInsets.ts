import { useEffect, useRef, type RefObject } from 'react';

/** Tells a scene how much of the screen the controls cover, so nothing important sits under them. */
export function useSceneInsets(
  footer: RefObject<HTMLElement | null>,
  apply: (top: number, bottom: number) => void,
  top = 64,
) {
  const latest = useRef(apply);
  latest.current = apply;
  useEffect(() => {
    const el = footer.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => latest.current(top, el.offsetHeight + 26);
    const watcher = new ResizeObserver(measure);
    watcher.observe(el);
    measure();
    return () => watcher.disconnect();
  }, [footer, top]);
}
