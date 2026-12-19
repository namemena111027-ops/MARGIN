import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CircleAlert, CircleCheck, Info, Shapes, TriangleAlert, Undo2, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { BUDGET_LEVEL_LABEL, type BudgetLevel } from '../../domain/budget';
import { formatMoney } from '../../domain/money';
import type { CurrencyCode, TransactionType } from '../../domain/types';
import { categoryColorVar } from '../../hooks/theme';
import { CATEGORY_ICONS } from './icons';
import styles from './misc.module.css';

export { styles as miscStyles };

/* ---------------------------------- Card --------------------------------- */

export function Card({
  title,
  subtitle,
  actions,
  children,
  className,
  flush,
  as: As = 'section',
  id,
  'aria-label': ariaLabel,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
  as?: 'section' | 'div' | 'article';
  id?: string;
  'aria-label'?: string;
}) {
  const headingId = id ? `${id}-title` : undefined;
  return (
    <As className={[styles.card, className].filter(Boolean).join(' ')} id={id} aria-labelledby={title && headingId ? headingId : undefined} aria-label={ariaLabel}>
      {(title || actions) && (
        <div className={styles.cardHeader}>
          <div>
            {title && (
              <h2 className={styles.cardTitle} id={headingId}>
                {title}
              </h2>
            )}
            {subtitle && <p className={styles.cardSubtitle}>{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className={flush ? styles.cardBodyFlush : styles.cardBody}>{children}</div>
    </As>
  );
}

/* --------------------------------- Badge --------------------------------- */

export type BadgeTone = 'neutral' | 'income' | 'expense' | 'transfer' | 'warning' | 'danger' | 'accent' | 'info';

export function Badge({ tone = 'neutral', children, icon }: { tone?: BadgeTone; children: ReactNode; icon?: ReactNode }) {
  return (
    <span className={[styles.badge, tone !== 'neutral' && styles[`badge-${tone}`]].filter(Boolean).join(' ')}>
      {icon}
      {children}
    </span>
  );
}

const TYPE_BADGE: Record<TransactionType, { tone: BadgeTone; label: string; Icon: LucideIcon }> = {
  income: { tone: 'income', label: '收入', Icon: ArrowDownLeft },
  expense: { tone: 'expense', label: '支出', Icon: ArrowUpRight },
  refund: { tone: 'income', label: '退款', Icon: Undo2 },
  transfer: { tone: 'transfer', label: '轉帳', Icon: ArrowLeftRight },
};

export function TypeBadge({ type }: { type: TransactionType }) {
  const { tone, label, Icon } = TYPE_BADGE[type];
  return (
    <Badge tone={tone} icon={<Icon size={12} aria-hidden="true" />}>
      {label}
    </Badge>
  );
}

const LEVEL_TONE: Record<BudgetLevel, BadgeTone> = { normal: 'accent', caution: 'warning', near: 'warning', reached: 'danger', over: 'danger' };
const LEVEL_ICON: Record<BudgetLevel, LucideIcon> = {
  normal: CircleCheck,
  caution: Info,
  near: TriangleAlert,
  reached: TriangleAlert,
  over: CircleAlert,
};

export function BudgetLevelBadge({ level }: { level: BudgetLevel }) {
  const Icon = LEVEL_ICON[level];
  return (
    <Badge tone={LEVEL_TONE[level]} icon={<Icon size={12} aria-hidden="true" />}>
      {BUDGET_LEVEL_LABEL[level]}
    </Badge>
  );
}

/* ------------------------------- EmptyState ------------------------------ */

export function EmptyState({
  icon,
  title,
  children,
  actions,
  compact,
}: {
  icon?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={[styles.empty, compact && styles.emptyCompact].filter(Boolean).join(' ')}>
      {icon && <div className={styles.emptyIcon}>{icon}</div>}
      <p className={styles.emptyTitle}>{title}</p>
      {children && <div className={styles.emptyText}>{children}</div>}
      {actions && <div className={styles.emptyActions}>{actions}</div>}
    </div>
  );
}

/* ------------------------------ ProgressBar ------------------------------ */

/** Budget / goal meter. The fill uses transform (GPU) and animates between values. */
export function ProgressBar({ ratio, level = 'normal', label, className }: { ratio: number; level?: BudgetLevel; label: string; className?: string }) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <div
      className={[styles.progress, styles[`progress-${level}`], className].filter(Boolean).join(' ')}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
    >
      <div className={styles.progressFill} style={{ transform: `scaleX(${clamped})` }} />
    </div>
  );
}

/* ------------------------------- Segmented ------------------------------- */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size,
}: {
  value: T;
  options: readonly { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
  size?: 'sm';
}) {
  const track = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = track.current;
    const active = node?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!node || !active) return;
    const place = () => {
      const left = active.offsetLeft;
      const width = active.offsetWidth;
      node.style.setProperty('--selection-x', `${left}px`);
      node.style.setProperty('--selection-size', `${width}px`);
    };
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(place);
    observer.observe(node);
    observer.observe(active);
    return () => observer.disconnect();
  }, [value]);
  return (
    <div ref={track} className={styles.segmented} role="radiogroup" aria-label={label} data-size={size}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          tabIndex={o.value === value ? 0 : -1}
          className={styles.segment}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            const i = options.findIndex((x) => x.value === value);
            if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
              e.preventDefault();
              const next = options[(i + 1) % options.length]!;
              onChange(next.value);
              (e.currentTarget.parentElement?.children[(i + 1) % options.length] as HTMLElement | undefined)?.focus();
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
              e.preventDefault();
              const prev = (i - 1 + options.length) % options.length;
              onChange(options[prev]!.value);
              (e.currentTarget.parentElement?.children[prev] as HTMLElement | undefined)?.focus();
            }
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------- Skeleton ------------------------------- */

export function Skeleton({ width = '100%', height = 16, style }: { width?: number | string; height?: number | string; style?: CSSProperties }) {
  return <div className={styles.skeleton} style={{ width, height, ...style }} aria-hidden="true" />;
}

/* ------------------------------ Category icon ---------------------------- */

export function CategoryIcon({ icon, colorSlot, size = 28, soft = false }: { icon: string; colorSlot: number; size?: number; soft?: boolean }) {
  const Icon = CATEGORY_ICONS[icon] ?? Shapes;
  const color = categoryColorVar(colorSlot);
  return (
    <span
      className={[styles.catIcon, soft && styles.catIconSoft].filter(Boolean).join(' ')}
      style={{
        width: size,
        height: size,
        background: soft ? `color-mix(in srgb, ${color} 16%, transparent)` : color,
        color: soft ? color : undefined,
      }}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.55)} strokeWidth={2} />
    </span>
  );
}

export function ColorDot({ colorSlot, size = 10 }: { colorSlot: number; size?: number }) {
  return <span className={styles.dot} style={{ background: categoryColorVar(colorSlot), width: size, height: size }} aria-hidden="true" />;
}

/* ---------------------------------- Money -------------------------------- */

/**
 * A signed amount. Direction is shown by sign AND color AND (for screen readers)
 * words, never by color alone.
 */
export function Amount({ amount, type, currency, className }: { amount: number; type: TransactionType; currency: CurrencyCode; className?: string }) {
  const sign = type === 'income' || type === 'refund' ? '+' : type === 'expense' ? '−' : '';
  const sr = type === 'income' ? '收入' : type === 'refund' ? '退款' : type === 'expense' ? '支出' : '轉帳';
  return (
    <span className={[styles.money, styles[`money-${type}`], className].filter(Boolean).join(' ')}>
      <span className="sr-only">{sr} </span>
      <span aria-hidden={sign ? 'true' : undefined}>{sign}</span>
      {formatMoney(amount, currency, { sign: 'never' })}
    </span>
  );
}
