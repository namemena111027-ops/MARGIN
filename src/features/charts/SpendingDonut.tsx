import { useMemo, useState } from 'react';
import { Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { categoryColor, useThemeColors } from '../../hooks/theme';
import { formatMoney, formatPercent } from '../../domain/money';
import { UNCATEGORIZED, type CategorySpend } from '../../domain/stats';
import type { Category, CurrencyCode } from '../../domain/types';
import { OTHER_EXPENSE_ID } from '../../data/defaults';
import { useReducedMotion } from '../../hooks/motion';
import { ColorDot } from '../../components/ui/misc';
import { ChartTooltipBox } from './ChartTooltip';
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

interface TooltipLikeProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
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
  const colors = useThemeColors();
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const data = useMemo(
    () =>
      slices.map((s) => ({
        ...s,
        fill: categoryColor(colors, s.colorSlot),
        className: styles.arc,
      })),
    [slices, colors],
  );
  const focused = slices.find((s) => s.key === hover);
  const summary = `支出分類：${slices.map((s) => `${s.name} ${formatMoney(s.value, currency)}（${formatPercent(s.share)}）`).join('、')}。`;

  return (
    <div className={styles.donutLayout}>
      <figure className={styles.donutBox} data-hover={!!focused} role="img" aria-label={summary} style={{ margin: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="70%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              stroke={colors.surface}
              strokeWidth={3}
              cornerRadius={3}
              isAnimationActive={!reduced}
              animationDuration={320}
              animationBegin={0}
              onMouseEnter={(_: unknown, index: number) => setHover(slices[index]?.key ?? null)}
              onMouseLeave={() => setHover(null)}
              onClick={(_: unknown, index: number) => {
                const s = slices[index];
                if (s && onSelect) onSelect(s);
              }}
              style={{ cursor: onSelect ? 'pointer' : undefined, outline: 'none' }}
            />
            <Tooltip
              content={(p: TooltipLikeProps) => {
                const d = p.active ? (p.payload?.[0]?.payload as (DonutSlice & { fill: string }) | undefined) : undefined;
                if (!d) return null;
                return (
                  <ChartTooltipBox
                    title={d.name}
                    rows={[{ key: 'v', name: `占 ${formatPercent(d.share)}`, value: formatMoney(d.value, currency), color: d.fill, shape: 'rect' }]}
                    footer={`${d.count} 筆支出`}
                  />
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className={styles.donutCenter} aria-hidden="true">
          <span className={styles.donutCenterLabel}>{focused?.name ?? centerLabel}</span>
          <span className={`${styles.donutCenterValue} tabular`}>{formatMoney(focused?.value ?? total, currency)}</span>
        </div>
      </figure>

      <ul className={styles.rankList} aria-label="支出分類排行">
        {slices.map((s) => {
          const content = (
            <>
              <ColorDot colorSlot={s.colorSlot} />
              <span className={styles.rankName} title={s.name}>{s.key === '__rest__' ? '其他' : s.name}</span>
              <span className="sr-only">，</span>
              <span className={styles.rankAmount}>{formatMoney(s.value, currency)}</span>
              <span className="sr-only">，占 </span>
              <span className={styles.rankShare}>{formatPercent(s.share)}</span>
              {onSelect && <span className="sr-only">，查看交易</span>}
              <span className={styles.rankBar} aria-hidden="true">
                <span
                  className={styles.rankBarFill}
                  style={{ display: 'block', background: categoryColor(colors, s.colorSlot), transform: `scaleX(${s.share})` }}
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
                  data-active={hover === s.key}
                  onMouseEnter={() => setHover(s.key)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(s.key)}
                  onBlur={() => setHover(null)}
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
