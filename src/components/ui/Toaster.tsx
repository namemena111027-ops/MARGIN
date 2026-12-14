import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast as toastApi, useUI, type Toast } from '../../store/ui';
import { IconButton } from './Button';
import styles from './Toaster.module.css';

function ToastItem({ t }: { t: Toast }) {
  const [paused, setPaused] = useState(false);
  const remaining = useRef(t.duration);
  const started = useRef(0);

  useEffect(() => {
    if (t.persistent || paused) return;
    started.current = Date.now();
    const timer = window.setTimeout(() => toastApi.dismiss(t.id), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - started.current;
    };
  }, [t.id, t.persistent, paused]);

  const Icon = t.kind === 'success' ? CircleCheck : t.kind === 'error' ? CircleAlert : Info;
  return (
    <div
      className={[styles.toast, styles[t.kind]].join(' ')}
      role={t.kind === 'error' ? 'alert' : 'status'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon size={18} className={styles.icon} aria-hidden="true" />
      <p className={styles.message}>
        <span className="sr-only">{t.kind === 'error' ? '錯誤：' : t.kind === 'success' ? '完成：' : '提示：'}</span>
        {t.message}
      </p>
      <div className={styles.actions}>
        {t.action && (
          <button
            type="button"
            className={styles.action}
            onClick={() => {
              t.action?.onAction();
              toastApi.dismiss(t.id);
            }}
          >
            {t.action.label}
          </button>
        )}
        <IconButton label="關閉通知" size="sm" onClick={() => toastApi.dismiss(t.id)}>
          <X size={16} aria-hidden="true" />
        </IconButton>
      </div>
    </div>
  );
}

export function Toaster() {
  const toasts = useUI((s) => s.toasts);
  // Rendered outside #root so toasts (e.g. "復原") stay usable while a modal makes #root inert.
  return createPortal(
    <div className={styles.region} role="region" aria-label="通知" aria-live="polite">
      {toasts.map((t) => (
        <ToastItem key={t.id} t={t} />
      ))}
    </div>,
    document.body,
  );
}
