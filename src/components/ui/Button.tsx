import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'md' | 'sm';
  icon?: ReactNode;
  loading?: boolean;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, loading = false, block = false, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  const cls = [styles.button, styles[variant], size === 'sm' && styles.sm, block && styles.block, loading && styles.loading, className]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <span className={styles.spinner} aria-hidden="true" /> : icon}
      {children}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name — required because the button shows only an icon. */
  label: string;
  size?: 'md' | 'sm';
  bordered?: boolean;
  tone?: 'default' | 'danger';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, size = 'md', bordered = false, tone = 'default', className, children, type = 'button', title, ...rest },
  ref,
) {
  const cls = [styles.iconButton, size === 'sm' && styles.sm, bordered && styles.bordered, tone === 'danger' && styles.danger, className]
    .filter(Boolean)
    .join(' ');
  return (
    <button ref={ref} type={type} className={cls} aria-label={label} title={title ?? label} {...rest}>
      {children}
    </button>
  );
});
