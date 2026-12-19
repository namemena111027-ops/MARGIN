import styles from './charts.module.css';

export interface TooltipRow {
  key: string;
  name: string;
  value: string;
  color: string;
  shape: 'line' | 'rect';
}

/** Values lead, names follow; line/rect keys mirror the mark. Text is rendered as text (never HTML). */
export function ChartTooltipBox({ title, rows, footer }: { title: string; rows: TooltipRow[]; footer?: string }) {
  return (
    <div className={styles.tooltip}>
      <div className={styles.tooltipTitle}>{title}</div>
      {rows.map((r) => (
        <div key={r.key} className={styles.tooltipRow}>
          <span className={r.shape === 'line' ? styles.keyLine : styles.keyRect} style={{ backgroundColor: r.color }} data-key={r.key} data-range={rows[0]?.shape === 'line' ? 'month' : undefined} aria-hidden="true" />
          <span className={styles.tooltipValue}>{r.value}</span>
          <span className={styles.tooltipName}>{r.name}</span>
        </div>
      ))}
      {footer && <div className={styles.tooltipTitle} style={{ marginTop: 4, marginBottom: 0 }}>{footer}</div>}
    </div>
  );
}
