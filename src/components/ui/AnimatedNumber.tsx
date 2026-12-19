import styles from './AnimatedNumber.module.css';

/** Paint the real amount immediately. Only a changed amount gets a new
 * inner span, so interrupted transitions never create intermediate balances. */
export function AnimatedNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const final = format(value);
  return (
    <span className={className} data-value={value}>
      <span key={final} className={styles.amount}>{final}</span>
    </span>
  );
}
