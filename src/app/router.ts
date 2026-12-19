import { useSyncExternalStore } from 'react';

/**
 * Minimal hash router. Hash URLs (…/#/transactions) work on GitHub Pages
 * sub-paths and survive a page refresh without any server rewrite rules.
 */

export const ROUTES = ['overview', 'transactions', 'budgets', 'insights', 'goals', 'settings'] as const;
export type RouteName = (typeof ROUTES)[number];

export interface Route {
  name: RouteName;
  params: URLSearchParams;
}

function parse(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  const [path = '', query = ''] = raw.split('?');
  const name = (ROUTES as readonly string[]).includes(path) ? (path as RouteName) : 'overview';
  return { name, params: new URLSearchParams(query) };
}

let current = parse(typeof window !== 'undefined' ? window.location.hash : '');
let origin = current.name;

export function routeDirection(destination: RouteName) {
  return Math.sign(ROUTES.indexOf(destination) - ROUTES.indexOf(origin));
}

const listeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    origin = current.name;
    current = parse(window.location.hash);
    listeners.forEach((l) => l());
  });
}

export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => current,
  );
}

export function hrefFor(name: RouteName, params?: Record<string, string>): string {
  const q = params ? new URLSearchParams(params).toString() : '';
  return `#/${name}${q ? `?${q}` : ''}`;
}

export function navigate(name: RouteName, params?: Record<string, string>): void {
  const href = hrefFor(name, params);
  if (window.location.hash === href) return;
  window.location.hash = href;
}

export const ROUTE_TITLES: Record<RouteName, { zh: string; en: string }> = {
  overview: { zh: '總覽', en: 'Overview' },
  transactions: { zh: '交易紀錄', en: 'Transactions' },
  budgets: { zh: '預算管理', en: 'Budgets' },
  insights: { zh: '支出分析', en: 'Insights' },
  goals: { zh: '儲蓄目標', en: 'Goals' },
  settings: { zh: '設定', en: 'Settings' },
};
