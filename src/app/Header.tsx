import { ChevronDown, ChevronLeft, ChevronRight, Plus, Settings } from 'lucide-react';
import { useState } from 'react';
import { Button, IconButton } from '../components/ui/Button';
import { MonthPicker } from './MonthPicker';
import { LedgerSearch } from './LedgerSearch';
import { LogoMark } from '../components/ui/Logo';
import { addMonths, formatMonthLabel, monthOf } from '../domain/dates';
import { ui, useUI } from '../store/ui';
import { hrefFor, navigate, ROUTE_TITLES, useRoute, type RouteName } from './router';
import styles from './Header.module.css';

const MONTH_SCOPED: RouteName[] = ['overview', 'transactions', 'budgets', 'insights'];

export function MonthSwitcher() {
  const month = useUI((s) => s.month);
  const today = useUI((s) => s.today);
  const current = monthOf(today);
  const [picker, setPicker] = useState(false);
  return (
    <div className={styles.month} role="group" aria-label="選擇月份">
      <IconButton label="上個月" size="sm" onClick={() => ui.selectMonth(addMonths(month, -1))}>
        <ChevronLeft size={18} aria-hidden="true" />
      </IconButton>
      <button type="button" className={styles.monthLabel} aria-haspopup="dialog" aria-expanded={picker} onClick={() => setPicker(true)}>
        <span aria-live="polite" data-testid="current-month">
          {formatMonthLabel(month)}
        </span>
        <ChevronDown size={13} aria-hidden />
      </button>
      <MonthPicker open={picker} onClose={() => setPicker(false)} />
      <IconButton label="下個月" size="sm" onClick={() => ui.selectMonth(addMonths(month, 1))}>
        <ChevronRight size={18} aria-hidden="true" />
      </IconButton>
      {month !== current && (
        <Button size="sm" variant="ghost" className={styles.thisMonth} onClick={() => ui.selectMonth(current)}>
          回到本月
        </Button>
      )}
    </div>
  );
}

export function Header() {
  const route = useRoute();
  const title = ROUTE_TITLES[route.name];
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <div className={styles.titleBlock}>
          <a className={styles.mobileLogo} href={hrefFor('overview')} aria-label="MARGIN 總覽">
            <LogoMark size={26} />
          </a>
          <h1 className={styles.title}>
            {title.zh}
            <span className={styles.titleEn} lang="en" aria-hidden="true">
              {title.en}
            </span>
          </h1>
        </div>
        {MONTH_SCOPED.includes(route.name) && <MonthSwitcher />}
        <div className={styles.actions}>
          {route.name !== 'transactions' && <LedgerSearch key={route.name} />}
          <Button variant="primary" icon={<Plus size={18} aria-hidden="true" />} className={styles.desktopAdd} onClick={() => ui.openTransactionForm({ mode: 'create' })}>
            <span className={styles.addLabel}>新增交易</span>
          </Button>
          {route.name !== 'settings' && (
            <IconButton label="設定" className={styles.settingsLink} onClick={() => navigate('settings')}>
              <Settings size={19} aria-hidden="true" />
            </IconButton>
          )}
        </div>
      </div>
    </header>
  );
}
