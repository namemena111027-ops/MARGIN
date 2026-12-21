import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Sector } from 'recharts';
import { categoryColorVar } from '../../hooks/theme';
import { formatMoney, formatPercent } from '../../domain/money';
import { UNCATEGORIZED, type CategorySpend } from '../../domain/stats';
import type { Category, CurrencyCode } from '../../domain/types';
import { OTHER_EXPENSE_ID } from '../../data/defaults';
import { durationMs, useReducedMotion } from '../../hooks/motion';
import { advance, ringLayout, type MotionShare } from './ring';
import styles from './charts.module.css';

export interface DonutSlice {
  key: string;
  /** Category ids represented by this slice (several for the folded "其他" slice). */
  categoryIds: string[];
  name: string;
  value: number;
  share: number;
  colorSlot: number;
  count: number;
}

/**
 * Top N categories by net spending; everything else — including the built-in
 * 「其他」 category — folds into one 「其他」 slice so no two gray slices appear.
 * Colors follow the category (its fixed slot), never its rank.
 */
export function buildDonutSlices(spend: readonly CategorySpend[], categoryById: Map<string, Category>, topN = 5): DonutSlice[] {
  const positive = spend.filter((s) => s.net > 0);
  const total = positive.reduce((sum, s) => sum + s.net, 0);
  if (total <= 0) return [];
  const named = positive.filter((s) => s.categoryId !== OTHER_EXPENSE_ID && s.categoryId !== UNCATEGORIZED && categoryById.has(s.categoryId));
  const top = named.slice(0, topN);
  const topIds = new Set(top.map((s) => s.categoryId));
  const rest = positive.filter((s) => !topIds.has(s.categoryId));
  const slices: DonutSlice[] = top.map((s) => {
    const c = categoryById.get(s.categoryId)!;
    return { key: s.categoryId, categoryIds: [s.categoryId], name: c.name, value: s.net, share: s.net / total, colorSlot: c.colorSlot, count: s.count };
  });
  if (rest.length > 0) {
    const value = rest.reduce((sum, s) => sum + s.net, 0);
    const onlyOther = rest.length === 1 && rest[0]!.categoryId === OTHER_EXPENSE_ID;
    slices.push({
      key: '__rest__',
      categoryIds: rest.map((s) => s.categoryId),
      name: onlyOther ? '其他' : `其他（${rest.length} 個分類）`,
      value,
      share: value / total,
      colorSlot: -1,
      count: rest.reduce((sum, s) => sum + s.count, 0),
    });
  }
  return slices;
}

// Interpolate only like-for-like sectors. A change in rank or membership must
// never animate the previous category's money under a different label.
function useAngles(slices: DonutSlice[], immediate: boolean) {
  const order = JSON.stringify(slices.map(s => s.key));
  const shares = slices.map(s => s.share).join(',');
  const last = useRef<{ order: string; parts: MotionShare[] } | null>(null);
  const [frame, setFrame] = useState(() => ({order, angles: ringLayout(slices)}));
  useLayoutEffect(() => {
    const target = shares ? shares.split(',').map(Number) : [];
    const previous = last.current;
    const finish = () => {
      last.current = {order, parts: target.map(share => ({share, velocity: 0}))};
      setFrame({order, angles: ringLayout(last.current.parts)});
    };
    if (immediate || previous?.order !== order || previous.parts.every((p,i) => !p.velocity && p.share === target[i])) return finish();
    const ms = durationMs(getComputedStyle(document.documentElement), '--dur-chart');
    if (!ms) return finish();
    const start = performance.now();
    let id: number;
    function tick(now: number) {
      const elapsed = Math.max(0, now - start);
      if (elapsed >= ms) return finish();
      const parts = previous!.parts.map((p,i) => advance(p, target[i]!, elapsed / 1000, 10000 / ms));
      last.current = {order, parts};
      setFrame({order, angles: ringLayout(parts)});
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [order, shares, immediate]);
  return !immediate && frame.order === order ? frame.angles : ringLayout(slices);
}

export function SpendingDonut({
  slices,
  total,
  currency,
  onSelect,
  centerLabel = '本月支出',
}: {
  slices: DonutSlice[];
  total: number;
  currency: CurrencyCode;
  onSelect?: (slice: DonutSlice) => void;
  centerLabel?: string;
}) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const mask = useId();
  const figure = useRef<HTMLElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [phase, setPhase] = useState(reduced || typeof IntersectionObserver === 'undefined' ? 'done' : 'waiting');
  const drawing = !reduced && phase !== 'done';
  useEffect(() => {
    const el = figure.current;
    if (!el || !drawing || phase !== 'waiting') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.intersectionRatio >= .25)) {
        setPhase('drawing');
        observer.disconnect();
      }
    }, { threshold: .25 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [phase, drawing]);
  const current = hover ?? selected;
  const focusIndex = slices.findIndex(s => s.key === current);
  const focused = slices[focusIndex];
  const angles = useAngles(slices, reduced || !!focused);
  function preview(key: string | null) {
    if (drawing) setPhase('done');
    setHover(key);
  }
  // WebKit can synthesize mouseover when scrolling past the last tap.
  // Ignore that transient preview on touch-only devices. Keep focus independent.
  function hoverPreview(key: string | null) {
    if (key === null || window.matchMedia('(any-hover: hover)').matches) preview(key);
  }
  function step(delta: number) {
    if (drawing) setPhase('done');
    setHover(null);
    const next = (focusIndex + 1 + delta + slices.length + 1) % (slices.length + 1);
    setSelected(slices[next - 1]?.key ?? null);
  }
  const summary = `支出分類：${slices.map((s) => `${s.name} ${formatMoney(s.value, currency)}（${formatPercent(s.share)}）`).join('、')}。`;

  return (
    <div className={styles.donutLayout} data-spending="">
      <figure ref={figure} className={styles.donutBox} data-hover={!!focused} aria-label={summary} style={{ margin: 0 }}>
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          {drawing && <defs>
            <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
              <circle cx="100" cy="100" r="80" fill="none" stroke="white" strokeWidth="40"
                strokeLinecap="round" transform="rotate(-90 100 100)" pathLength="1"
                strokeDasharray="1 1" strokeDashoffset="1" className={phase === 'drawing' ? styles.trace : undefined}
                onAnimationEnd={() => setPhase('done')} />
            </mask>
          </defs>}
          <g mask={drawing ? `url(#${mask})` : undefined}>
            {slices.map((slice, i) => {
              const fill = categoryColorVar(slice.colorSlot);
              return (
                <g key={slice.key} data-slice={slice.key} data-active={current === slice.key}
                  onPointerDown={() => setPhase('done')}
                  style={{ cursor: onSelect ? 'pointer' : undefined }}
                  onMouseEnter={() => hoverPreview(slice.key)}
                  onMouseLeave={() => hoverPreview(null)}
                  onClick={() => onSelect?.(slice)}>
                  {slices.length === 1
                    ? <circle cx={100} cy={100} r={80.75} strokeWidth={28.5} stroke={fill} fill="none" />
                    : <Sector cx={100} cy={100} innerRadius={66.5} outerRadius={95}
                        {...angles[i]!} stroke="var(--surface)" strokeWidth={3} cornerRadius={3} fill={fill} />}
                </g>
              );
            })}
          </g>
        </svg>
        <button type="button" className={styles.donutCenter}
          onClick={() => step(1)}
          onKeyDown={event => {
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault();
              step(event.key === 'ArrowRight' ? 1 : -1);
            } else if (event.key === 'Escape' || event.key === 'Home') {
              event.preventDefault();
              setSelected(null);
            }
          }}>
          <span aria-live="polite" aria-atomic="true">
            <span className={styles.readout} key={focused?.key ?? 'total'}>
              <span className={styles.donutCenterLabel}>{focused?.name ?? centerLabel}</span>
              <span className={`${styles.donutCenterValue} tabular`}>{formatMoney(focused?.value ?? total, currency)}</span>
              {focused && <span className="sr-only">{formatPercent(focused.share)} · {focused.count} 筆</span>}
            </span>
          </span>
          <span className="sr-only">，按一下查看下一項，按 Escape 回到總額</span>
        </button>
      </figure>

      <ul className={styles.rankList} aria-label="支出分類排行">
        {slices.map(s => {
          const fill = categoryColorVar(s.colorSlot);
          const content = (
            <>
              <span aria-hidden="true" className={styles.dot} style={{ background: fill }} />
              <span className={styles.rankName} title={s.name}>{s.key === '__rest__' ? '其他' : s.name}</span>
              <span className="sr-only">，</span>
              <span className={styles.rankAmount}>{formatMoney(s.value, currency)}</span>
              <span className="sr-only">，占 </span>
              <span className={styles.rankShare}>{formatPercent(s.share)}</span>
              {onSelect && <span className="sr-only">，{s.count} 筆支出，查看交易</span>}
              <span className={styles.rankBar} aria-hidden="true">
                <span
                  className={styles.rankBarFill}
                  style={{ display: 'block', background: fill, transform: `scaleX(${s.share})` }}
                />
              </span>
            </>
          );
          return (
            <li key={s.key}>
              {onSelect ? (
                <button
                  type="button"
                  className={styles.rankRow}
                  data-active={current === s.key}
                  onMouseEnter={() => hoverPreview(s.key)}
                  onMouseLeave={() => hoverPreview(null)}
                  onFocus={() => preview(s.key)}
                  onBlur={() => preview(null)}
                  onClick={() => onSelect(s)}
                >
                  {content}
                </button>
              ) : (
                <div className={styles.rankRow}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
