import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { usePresence } from '../../hooks/motion';
import { IconButton } from './Button';
import styles from './Modal.module.css';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Open modals, bottom → top. Only the top one is interactive and receives keys. */
const stack: { id: string; el: HTMLElement | null }[] = [];

function syncInert() {
  const root = document.getElementById('root');
  if (root) root.inert = stack.length > 0;
  stack.forEach((entry, i) => {
    if (entry.el) entry.el.inert = i !== stack.length - 1;
  });
  document.body.style.overflow = stack.length > 0 ? 'hidden' : '';
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Close when the backdrop is clicked. Default true. */
  dismissible?: boolean;
  /** Used by forms: footer buttons can submit via form attribute. */
  labelledById?: string;
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md', initialFocusRef, dismissible = true }: ModalProps) {
  const id = useId();
  const titleId = `${id}-title`;
  const descId = description ? `${id}-desc` : undefined;
  const { mounted, closing } = usePresence(open, 260);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  const returnFocusRef = useRef<HTMLElement | null>(null);

  // Register while open (not while closing) so the page is usable again immediately on close.
  // A layout effect keeps `inert` in step with the rendered UI: there is no frame in which
  // the page is already visible but still inert (or a dialog is visible but not yet trapping).
  useLayoutEffect(() => {
    if (!open) return;
    // Captured before the page becomes inert (which would blur the trigger).
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    const trigger = returnFocusRef.current;
    if (trigger && trigger !== document.body && trigger.id !== 'main') {
      const r = trigger.getBoundingClientRect();
      const dx = (r.left + r.width / 2 - window.innerWidth / 2) * .045;
      const dy = (r.top + r.height / 2 - window.innerHeight / 2) * .045;
      dialogRef.current?.style.setProperty('--from-x', `${Math.max(-22, Math.min(22, dx))}px`);
      dialogRef.current?.style.setProperty('--from-y', `${Math.max(-16, Math.min(16, dy))}px`);
    }
    const entry = { id, el: backdropRef.current };
    stack.push(entry);
    syncInert();
    const target = initialFocusRef?.current ?? dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? dialogRef.current;
    target?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (stack[stack.length - 1]?.id !== id) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.closest('[inert]') && (el.offsetParent !== null || el === document.activeElement));
      if (items.length === 0) {
        e.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const index = stack.findIndex((s) => s.id === id);
      if (index >= 0) stack.splice(index, 1);
      if (entry.el) entry.el.inert = false;
      syncInert();
    };
    // initialFocusRef is read once on open by design.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, id]);

  // Focus goes back to the trigger in a passive effect: a layout-effect cleanup runs inside
  // React's commit, which restores the previously focused element afterwards.
  useEffect(() => {
    if (!open) return;
    return () => {
      const target = returnFocusRef.current;
      if (target && document.contains(target)) target.focus({ preventScroll: true });
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <div
      ref={backdropRef}
      inert={closing}
      className={[styles.backdrop, closing && styles.closing].filter(Boolean).join(' ')}
      onMouseDown={(e) => {
        if (dismissible && e.target === e.currentTarget && open) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={[styles.dialog, size !== 'md' && styles[size]].filter(Boolean).join(' ')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
      >
        <div className={styles.header}>
          <div className={styles.titles}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            {description && (
              <p id={descId} className={styles.description}>
                {description}
              </p>
            )}
          </div>
          <IconButton label="關閉" size="sm" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </IconButton>
        </div>
        {children !== undefined && <div className={styles.body}>{children}</div>}
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export const modalStyles = styles;
