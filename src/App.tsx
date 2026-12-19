import { Suspense, useEffect } from 'react';
import { Toaster } from './components/ui/Toaster';
import { Banners } from './app/Banners';
import { AppShell } from './app/AppShell';
import { Onboarding } from './features/onboarding/Onboarding';
import { startCrossTabSync, store, useAppData } from './store/store';
import { toast, ui } from './store/ui';


function useThemeAndMotion() {
  const theme = useAppData((d) => d.settings.theme);
  const motion = useAppData((d) => d.settings.motion);
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      root.dataset.theme = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    const root = document.documentElement;
    if (motion === 'reduce') root.dataset.motion = 'reduce';
    else delete root.dataset.motion;
  }, [motion]);
}

export function App() {
  useThemeAndMotion();
  const onboarded = useAppData((d) => d.settings.onboarded);

  useEffect(() => {
    const stop = startCrossTabSync(() => toast.info('已載入在其他分頁所做的變更。'));
    const onFocus = () => ui.refreshToday();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    const boot = store.getBoot();
    if (boot.kind === 'loaded' && boot.warnings.length) toast.info(`資料已載入並自動修正：${boot.warnings.join('；')}`);
    return () => {
      stop();
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  if (!onboarded) return (
    <>
      <Banners />
      <Onboarding />
      <Toaster />
    </>
  );
  return (
    <Suspense fallback={null}>
      <AppShell />
    </Suspense>
  );
}
