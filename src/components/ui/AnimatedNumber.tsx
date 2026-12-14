import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../../hooks/motion';

/**
 * Animates between numeric values (e.g. $5,000 → $5,500) in 320 ms (--dur-slow).
 * Screen readers and tests always get the exact final value; the moving digits
 * are aria-hidden. With reduced motion the value updates instantly.
 */
export function AnimatedNumber({ value, format, duration = 320, className }: { value: number; format: (n: number) => string; duration?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  const frame = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    if (from === value) return;
    if (prefersReducedMotion() || !Number.isFinite(from)) {
      fromRef.current = value;
      frame.current = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(frame.current);
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      const next = t >= 1 ? value : Math.round(from + (value - from) * eased);
      fromRef.current = next;
      setShown(next);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [value, duration]);

  const final = format(value);
  return (
    <span className={className} data-value={value}>
      <span aria-hidden="true">{shown === value ? final : format(shown)}</span>
      <span className="sr-only">{final}</span>
    </span>
  );
}
