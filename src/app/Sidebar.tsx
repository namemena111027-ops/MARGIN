import { ChartPie, LayoutDashboard, ArrowLeftRight, Lock, PanelLeftClose, PanelLeftOpen, Settings, Target, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { LogoMark } from '../components/ui/Logo';
import { ui, useUI } from '../store/ui';
import { hrefFor, ROUTE_TITLES, useRoute, type RouteName } from './router';
import styles from './Sidebar.module.css';

export const NAV_ITEMS: { name: RouteName; Icon: LucideIcon }[] = [
  { name: 'overview', Icon: LayoutDashboard },
  { name: 'transactions', Icon: ArrowLeftRight },
  { name: 'budgets', Icon: Wallet },
  { name: 'insights', Icon: ChartPie },
  { name: 'goals', Icon: Target },
  { name: 'settings', Icon: Settings },
];

export function Sidebar() {
  const route = useRoute();
  const collapsed = useUI((s) => s.sidebarCollapsed);
  return (
    <aside className={[styles.sidebar, collapsed && styles.isCollapsed].filter(Boolean).join(' ')} aria-label="主要導覽">
      <a className={styles.brand} href={hrefFor('overview')}>
        <LogoMark size={30} />
        <span className={styles.brandText}>
          <span className={styles.brandName}>MARGIN</span>
          <span className={styles.brandSub}>Understand where your money goes.</span>
        </span>
        <span className="sr-only">（前往總覽）</span>
      </a>
      <nav className={styles.nav}>
        {NAV_ITEMS.map(({ name, Icon }) => (
          <a
            key={name}
            href={hrefFor(name)}
            className={styles.item}
            aria-current={route.name === name ? 'page' : undefined}
            data-tooltip={ROUTE_TITLES[name].zh}
          >
            <Icon size={19} aria-hidden="true" />
            <span className={styles.label}>{ROUTE_TITLES[name].zh}</span>
            <span className={styles.labelEn} aria-hidden="true">
              {ROUTE_TITLES[name].en}
            </span>
          </a>
        ))}
      </nav>
      <div className={styles.footer}>
        <p className={styles.privacy} title="此版本使用本機儲存，資料不會自動同步至其他裝置。">
          <Lock size={14} aria-hidden="true" />
          <span className={styles.privacyText}>資料只儲存在這個瀏覽器，不會上傳或同步。</span>
        </p>
        <button
          type="button"
          className={styles.toggle}
          onClick={() => ui.setSidebarCollapsed(!collapsed)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? '展開側邊欄' : '收合側邊欄'}
          data-tooltip={collapsed ? '展開側邊欄' : undefined}
        >
          {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
          <span className={styles.label}>收合側邊欄</span>
        </button>
      </div>
    </aside>
  );
}
