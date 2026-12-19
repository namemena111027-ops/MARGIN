import { ArrowLeftRight, ChartPie, LayoutDashboard, Menu, Plus, Settings, Target, Wallet } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Modal } from '../components/ui/Modal';
import { ui } from '../store/ui';
import { hrefFor, ROUTE_TITLES, useRoute, type RouteName } from './router';
import styles from './MobileNav.module.css';

const MORE: { name: RouteName; Icon: typeof Target }[] = [
  { name: 'insights', Icon: ChartPie },
  { name: 'goals', Icon: Target },
  { name: 'settings', Icon: Settings },
];

/** Bottom tab bar for phones (touch targets ≥ 48px). */
export function MobileNav() {
  const route = useRoute();
  const [moreOpen, setMoreOpen] = useState(false);
  const inMore = MORE.some((m) => m.name === route.name);
  const link = (name: RouteName, Icon: typeof Target) => (
    <a href={hrefFor(name)} className={styles.item} aria-current={route.name === name ? 'page' : undefined}>
      <Icon size={21} aria-hidden="true" />
      <span>{ROUTE_TITLES[name].zh}</span>
    </a>
  );
  return (
    <>
      <nav className={styles.nav} aria-label="主要導覽（手機）"
        style={{ '--tab': inMore ? 4 : route.name === 'budgets' ? 3 : route.name === 'transactions' ? 1 : 0 } as CSSProperties}>
        <span className={styles.indicator} aria-hidden="true" />
        {link('overview', LayoutDashboard)}
        {link('transactions', ArrowLeftRight)}
        <button type="button" className={styles.add} aria-label="新增交易" onClick={() => ui.openTransactionForm({ mode: 'create' })}>
          <Plus size={24} aria-hidden="true" />
        </button>
        {link('budgets', Wallet)}
        <button
          type="button"
          className={styles.item}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          aria-current={inMore ? 'page' : undefined}
          onClick={() => setMoreOpen(true)}
        >
          <Menu size={21} aria-hidden="true" />
          <span>更多</span>
        </button>
      </nav>
      <Modal open={moreOpen} onClose={() => setMoreOpen(false)} title="更多功能" size="sm">
        <ul className={styles.sheetList}>
          {MORE.map(({ name, Icon }) => (
            <li key={name}>
              <a href={hrefFor(name)} className={styles.sheetLink} aria-current={route.name === name ? 'page' : undefined} onClick={() => setMoreOpen(false)}>
                <Icon size={20} aria-hidden="true" />
                {ROUTE_TITLES[name].zh}
              </a>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
