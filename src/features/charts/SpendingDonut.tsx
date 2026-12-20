import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Circle, Diamond, Plus, Square, Star, Triangle } from 'lucide-react';
import { categoryColor, useThemeColors } from '../../hooks/theme';
import { formatMoney, formatPercent } from '../../domain/money';
import { UNCATEGORIZED, type CategorySpend } from '../../domain/stats';
import type { Category, CurrencyCode } from '../../domain/types';
import { OTHER_EXPENSE_ID } from '../../data/defaults';
import { useReducedMotion } from '../../hooks/motion';
import { ringSegment } from './ring';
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

const MARKS = [Circle, Diamond, Triangle, Square, Plus, Star] as const;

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
  const colors = useThemeColors();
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
  const data = useMemo(() => {
    return slices.map((s, i) => {
      const offset = slices.slice(0, i).reduce((sum, item) => sum + item.share, 0);
      const segment = ringSegment(offset, s.share);
      return { ...segment, slice: s, Mark: MARKS[i % MARKS.length]!, fill: categoryColor(colors, s.colorSlot) };
    });
  }, [slices, colors]);
  const current = hover ?? selected;
  const focusIndex = data.findIndex(item => item.slice.key === current);
  const target = data[focusIndex];
  const focused = target?.slice;
  // Keep a single bearing indicator. Take the short way across 12 o'clock.
  const pointer = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const node = pointer.current;
    if (!node || !target) return;
    const to = Math.atan2(target.x - 100, 100 - target.y) * 180 / Math.PI;
    const from = parseFloat(node.style.rotate);
    const bearing = Number.isFinite(from) ? from + ((to - from) % 360 + 540) % 360 - 180 : to;
    node.style.rotate = bearing + 'deg';
  }, [target]);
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
    const next = (focusIndex + 1 + delta + data.length + 1) % (data.length + 1);
    setSelected(data[next - 1]?.slice.key ?? null);
  }
  const summary = `支出分類：${slices.map((s) => `${s.name} ${formatMoney(s.value, currency)}（${formatPercent(s.share)}）`).join('、')}。`;

  return (
    <div className={styles.donutLayout}>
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
            {data.map(({ d, fill, x, y, size, Mark, slice }) => {
              const active = current === slice.key;
              const side = active ? 14 : size;
              return (
                <g key={slice.key} data-active={active} data-ring-part="">
                  {/* The target stays still while the visible segment lifts. */}
                  <path d={d} data-slice={slice.key} fill="transparent" fillRule="evenodd"
                    onPointerDown={() => setPhase('done')}
                    style={{ cursor: onSelect ? 'pointer' : undefined }}
                    onMouseEnter={() => hoverPreview(slice.key)}
                    onMouseLeave={() => hoverPreview(null)}
                    onClick={() => onSelect?.(slice)} />
                  <g className={styles.ink} pointerEvents="none">
                    <path d={d} fill={fill} fillRule="evenodd" />
                    {(side >= 9) && <g transform={`translate(${x} ${y})`}>
                      {active && size < 14 && <circle r="9" fill={fill} />}
                      <Mark x={-side/2} y={-side/2} width={side} height={side} strokeWidth={3} color="var(--surface)" />
                    </g>}
                  </g>
                </g>
              );
            })}
          </g>
          <g ref={pointer} className={styles.pointer} data-visible={!!focused} pointerEvents="none">
            <path d="M95 42 Q100 35 105 42 Q105 43 100 43 Q95 43 95 42Z" fill="var(--text-primary)" />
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
              <span className={styles.detail}>
                {focused ? `${formatPercent(focused.share)} · ${focused.count} 筆` : '逐項查看'}
                <ChevronRight size={12} aria-hidden="true" />
              </span>
            </span>
          </span>
          <span className="sr-only">，按一下查看下一項，按 Escape 回到總額</span>
        </button>
      </figure>

      <ul className={styles.rankList} aria-label="支出分類排行">
        {data.map(({ slice: s, Mark, fill }) => {
          const content = (
            <>
              <Mark aria-hidden="true" className={styles.mark} size={15} strokeWidth={3} color={fill} />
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
