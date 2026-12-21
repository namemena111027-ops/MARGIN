import { useLayoutEffect, useRef } from 'react';
import { durationMs, useReducedMotion } from '../../hooks/motion';
import styles from './AnimatedNumber.module.css';

/** Keep the live balance exact, even mid-roll. Align places from the right so
 * crossing a thousands separator doesn't animate unrelated digits. */
export function AnimatedNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const final = format(value);
  const root = useRef<HTMLSpanElement>(null);
  const previous = useRef({value, final});
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = { value, final };
    const el = root.current;
    if (!el || reduced || old.value === value || old.final === final) return;
    const style = getComputedStyle(el);
    const duration = durationMs(style, '--dur-roll');
    const stagger = durationMs(style, '--stagger');
    const animations: Animation[] = [];
    el.querySelectorAll<HTMLElement>('[data-place]').forEach(digit => {
      const position = Number(digit.dataset.place);
      if (digit.textContent === old.final.at(-position)) return;
      animations.push(digit.animate([
        { transform: 'translateY(' + (value > old.value ? '.76em)' : '-.76em)'), opacity: .45 },
        { transform: 'none', opacity: 1 },
      ], { duration, delay: Math.min(position - 1, 3) * stagger,
        fill: 'backwards', easing: style.getPropertyValue('--ease-data').trim() }));
    });
    return () => animations.forEach(a => a.cancel());
  }, [final, value, reduced]);
  return (
    <span className={className} data-value={value}>
      <span ref={root} className={styles.amount}>
        {final.split('').map((char,i) => /[0-9]/.test(char)
          ? <span className={styles.slot} key={final.length-i}><span data-place={final.length-i}>{char}</span></span>
          : char)}
      </span>
    </span>
  );
}
