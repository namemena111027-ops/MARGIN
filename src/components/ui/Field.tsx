import { CircleAlert, Search, X } from 'lucide-react';
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import styles from './Field.module.css';

export { styles as fieldStyles };

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
  /** Renders the control; receives the ids to wire up label / description / error. */
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
}

/** Label + control + hint + error, with aria wiring so errors are announced with the field. */
export function Field({ label, error, hint, optional, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <div className={[styles.field, className].filter(Boolean).join(' ')}>
      <label className={styles.label} htmlFor={id}>
        {label}
        {optional && <span className={styles.optional}>選填</span>}
      </label>
      {children({ id, describedBy, invalid: !!error })}
      {error && (
        <p className={styles.error} id={errorId}>
          <CircleAlert size={14} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {hint && !error && (
        <p className={styles.hint} id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; size_?: 'sm' | 'md' }>(
  function TextInput({ invalid, className, size_, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={[styles.control, size_ === 'sm' && styles.sm, className].filter(Boolean).join(' ')}
        aria-invalid={invalid || undefined}
        {...rest}
      />
    );
  },
);

export const SelectInput = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean; size_?: 'sm' | 'md' }>(
  function SelectInput({ invalid, className, size_, children, ...rest }, ref) {
    return (
      <select
        ref={ref}
        className={[styles.control, size_ === 'sm' && styles.sm, className].filter(Boolean).join(' ')}
        aria-invalid={invalid || undefined}
        {...rest}
      >
        {children}
      </select>
    );
  },
);

export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { invalid?: boolean }>(function TextArea(
  { invalid, className, ...rest },
  ref,
) {
  return <textarea ref={ref} className={[styles.control, className].filter(Boolean).join(' ')} aria-invalid={invalid || undefined} {...rest} />;
});

export const MoneyInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean; symbol: string }>(
  function MoneyInput({ invalid, symbol, className, ...rest }, ref) {
    return (
      <div className={styles.money} style={{ ['--prefix-w' as string]: `${Math.max(symbol.length, 1) * 9}px` }}>
        <span className={styles.prefix} aria-hidden="true">
          {symbol}
        </span>
        <input
          ref={ref}
          inputMode="decimal"
          autoComplete="off"
          className={[styles.control, className].filter(Boolean).join(' ')}
          aria-invalid={invalid || undefined}
          {...rest}
        />
      </div>
    );
  },
);

export function SearchField({
  value,
  onChange,
  label,
  placeholder,
  className,
  id,
  size_,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
  id?: string;
  size_?: 'sm' | 'md';
}) {
  return (
    <div className={[styles.search, className].filter(Boolean).join(' ')} role="search">
      <Search size={16} aria-hidden="true" />
      <input
        id={id}
        type="search"
        className={[styles.control, size_ === 'sm' && styles.sm].filter(Boolean).join(' ')}
        value={value}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation();
            onChange('');
          }
        }}
      />
      {value && (
        <button type="button" className={styles.clear} aria-label="清除搜尋" onClick={() => onChange('')}>
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Spreads the ids a <Field> provides onto a control: `<TextInput {...ctl(p)} />`. */
export function ctl(p: { id: string; describedBy: string | undefined; invalid: boolean }) {
  return { id: p.id, 'aria-describedby': p.describedBy, invalid: p.invalid };
}
