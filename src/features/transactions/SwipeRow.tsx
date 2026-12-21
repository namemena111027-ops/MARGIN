import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import styles from './TransactionList.module.css';

const travel = 84;
type Drag = { id: number; x: number; y: number; start: number; offset: number; active: boolean };

/** A drag can only reveal an action. Deletion still goes through ConfirmDialog. */
export function SwipeRow({ children, onEdit, onDelete, title }: {
  children: ReactNode; onEdit: () => void; onDelete?: () => void; title: string;
}) {
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLLIElement>(null);
  const drag = useRef<Drag | null>(null);
  const action = useRef<HTMLButtonElement>(null);
  const suppressClick = useRef(false);
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!row.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);

  function begin(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary) return;
    suppressClick.current = false;
    if (!onDelete || e.pointerType === 'mouse') return;
    const transform = getComputedStyle(e.currentTarget).transform;
    const start = transform === 'none' ? 0 : -new DOMMatrixReadOnly(transform).m41;
    drag.current = {id: e.pointerId, x: e.clientX, y: e.clientY, active: false, start, offset: start};
  }
  function move(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = d.x - e.clientX;
    if (!d.active) {
      const dy = Math.abs(e.clientY - d.y);
      if (Math.max(Math.abs(dx), dy) < 8) return;
      if (dy >= Math.abs(dx) || (dx < 0 && !open)) {
        drag.current = null;
        return;
      }
      d.active = suppressClick.current = true;
      e.currentTarget.setPointerCapture(d.id);
      e.currentTarget.dataset.dragging = '';
    }
    d.offset = Math.min(travel, Math.max(0, d.start + dx));
    e.currentTarget.style.transform = 'translateX(' + -d.offset + 'px)';
  }
  function end(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (!d.active) return;
    if (e.type === 'pointerup') setOpen(d.offset > travel / 2);
    delete e.currentTarget.dataset.dragging;
    e.currentTarget.style.removeProperty('transform');
  }
  const ask = useCallback(() => {
    row.current?.querySelector('button')?.focus({preventScroll:true});
    setOpen(false);
    onDelete?.();
  }, [onDelete]);

  // Handle only a stationary tap on the visible action. Cancel its synthetic
  // mouse events before mounting the dialog, so they cannot hit the backdrop.
  useLayoutEffect(() => {
    const el = action.current;
    if (!open || !el) return;
    let start: Touch | undefined;
    function beginTap(e: TouchEvent) {
      start = e.touches.length === 1 ? e.touches[0] : undefined;
    }
    function release(e: TouchEvent) {
      const end = e.changedTouches[0];
      if (!start || !end || end.identifier !== start.identifier || !e.cancelable) return;
      e.preventDefault();
      if (Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 8) return;
      if (el?.contains(document.elementFromPoint(end.clientX, end.clientY))) ask();
    }
    el.addEventListener('touchstart', beginTap, {passive:true});
    el.addEventListener('touchend', release, {passive:false});
    return () => {
      el.removeEventListener('touchstart', beginTap);
      el.removeEventListener('touchend', release);
    };
  }, [open, ask]);

  return (
    <li ref={row} className={onDelete ? styles.swipe : undefined} data-open={open}
      style={onDelete ? { '--travel': travel + 'px' } as React.CSSProperties : undefined}
      onKeyDown={e => {
        if (open && e.key === 'Escape') {
          setOpen(false);
          row.current?.querySelector('button')?.focus();
        }
      }}>
      <button type="button" data-testid="transaction-row" className={styles.row}
        onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
        onLostPointerCapture={e => { if (e.target === e.currentTarget) end(e); }}
        onClick={e => {
          if (e.detail && suppressClick.current) return;
          if (open) setOpen(false);
          else onEdit();
        }}>
        {children}
      </button>
      {onDelete && <button type="button" aria-label={'刪除「' + title + '」'} disabled={!open}
        ref={action} className={styles.remove} aria-hidden={!open} onClick={ask}>
        <Trash2 size={18} aria-hidden="true" />刪除
      </button>}
    </li>
  );
}
