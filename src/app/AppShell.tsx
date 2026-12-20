import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { Toaster } from '../components/ui/Toaster';
import { TransactionFormModal } from '../features/transactions/TransactionFormModal';
import { useUI, ui } from '../store/ui';
import styles from './AppShell.module.css';
import { Banners } from './Banners';
import { Header } from './Header';
import { MobileNav } from './MobileNav';
import { PageFallback } from './PageFallback';
import { navigate, routeDirection, ROUTE_TITLES, useRoute, type RouteName } from './router';
import OverviewPage from '../pages/OverviewPage';
import { Sidebar } from './Sidebar';

const PAGES: Record<RouteName, ComponentType> = {
  overview: OverviewPage,
  transactions: lazy(() => import('../pages/TransactionsPage')),
  budgets: lazy(() => import('../pages/BudgetsPage')),
  insights: lazy(() => import('../pages/InsightsPage')),
  goals: lazy(() => import('../pages/GoalsPage')),
  settings: lazy(() => import('../pages/SettingsPage')),
};

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

/** Keyboard shortcuts: N = new transaction, / = search. Ignored while typing or when a dialog is open. */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || document.getElementById('root')?.inert) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        ui.openTransactionForm({ mode: 'create' });
      } else if (e.key === '/') {
        const search = document.querySelector<HTMLInputElement>('#transactions-search, #global-search');
        if (search?.getClientRects().length) {
          e.preventDefault();
          search.focus();
        } else {
          e.preventDefault();
          navigate('transactions', { focus: 'search' });
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

export function AppShell() {
  const route = useRoute();
  const collapsed = useUI((s) => s.sidebarCollapsed);
  const Page = PAGES[route.name];
  useShortcuts();

  useEffect(() => {
    document.title = `${ROUTE_TITLES[route.name].zh}｜MARGIN`;
    window.scrollTo({ top: 0 });
    // Move focus to the main region for screen-reader / keyboard users after navigation.
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [route.name]);

  useEffect(() => {
    if (!window.location.hash) navigate('overview');
  }, []);

  return (
    <div className={[styles.shell, collapsed && styles.collapsed].filter(Boolean).join(' ')}>
      <a className={styles.skip} href="#main" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main')?.focus();
      }}>
        跳到主要內容
      </a>
      <Sidebar />
      <div className={styles.main}>
        <Header />
        <main id="main" tabIndex={-1} className={styles.content} style={{ outline: 'none' }}>
          <Banners />
          <Suspense fallback={<PageFallback />}>
            <div key={route.name} className={styles.page} data-route={route.name} data-direction={routeDirection(route.name)}>
              <Page />
            </div>
          </Suspense>
        </main>
      </div>
      <MobileNav />
      <TransactionFormModal />
      <Toaster />
    </div>
  );
}
