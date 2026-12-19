import { ArrowRight, FlaskConical, Lock, ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, IconButton } from '../../components/ui/Button';
import { Wordmark } from '../../components/ui/Logo';
import { navigate } from '../../app/router';
import { generateDemoData } from '../../data/demo';
import { dailySeries, totalsForMonth } from '../../domain/stats';
import { formatMoney } from '../../domain/money';
import { addMonths, formatMonthLabel, monthOf } from '../../domain/dates';
import { finishOnboarding, loadDemoData } from '../../store/actions';
import { toast, useUI } from '../../store/ui';
import styles from './Onboarding.module.css';

// This preview never touches storage. The same deterministic generator
// supplies the opt-in sample ledger on the next screen.
function SampleWindow({ today }: { today: string }) {
  const [offset, setOffset] = useState(0);
  const sample = useMemo(() => generateDemoData(today), [today]);
  const month = addMonths(monthOf(today), offset);
  const totals = totalsForMonth(sample.transactions, month);
  const points = dailySeries(sample.transactions, month).filter(p => p.date <= today);
  const scale = Math.max(1, ...points.map(p => p.cumulativeExpense));
  const line = points.map((p, i) => `${i * 180 / Math.max(1, points.length - 1)},${50 - 46 * p.cumulativeExpense / scale}`).join(' ');
  return (
    <section className={styles.window} aria-label="範例收支預覽">
      <div className={styles.sampleTop}>
        <span><FlaskConical size={15} aria-hidden="true" /> 範例資料</span>
        <div>
          <IconButton size="sm" label="預覽前一個月" disabled={offset === -2} onClick={() => setOffset(offset - 1)}><ChevronLeft size={17} /></IconButton>
          {formatMonthLabel(month)}
          <IconButton size="sm" label="預覽下一個月" disabled={offset === 0} onClick={() => setOffset(offset + 1)}><ChevronRight size={17} /></IconButton>
        </div>
      </div>
      <div className={styles.sampleFigure} aria-live="polite">
        <span>本月淨結餘</span>
        <strong key={month}>{formatMoney(totals.net, 'TWD', { sign: 'always' })}</strong>
        <p>收入 {formatMoney(totals.income, 'TWD')} <span>／</span> 支出 {formatMoney(totals.expense, 'TWD')}</p>
      </div>
      <div className={styles.daily}>
        <span>累計支出</span>
        <svg className={styles.plot} key={month} role="img" viewBox="-4 0 188 54" preserveAspectRatio="none"
          aria-label={`1 日至 ${points.length} 日累計支出 ${formatMoney(totals.expense, 'TWD')}`}>
          <defs>
            <linearGradient id="fill" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".22" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <polygon points={`0,54 ${line} ${points.length === 1 ? 0 : 180},54`} fill="url(#fill)" />
          <polyline pathLength="1" strokeLinecap="round" points={line} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <circle cx={points.length === 1 ? 0 : 180} cy={50 - 46 * totals.expense / scale} r="3" fill="currentColor" />
        </svg>
      </div>
    </section>
  );
}

export function Onboarding() {
  const today = useUI((s) => s.today);
  const start = () => {
    const r = finishOnboarding();
    if (!r.ok) toast.error(r.error);
    else navigate('overview');
  };

  const startDemo = () => {
    const c = loadDemoData(today);
    if (!c.ok) toast.error(c.error);
    else toast.success('已載入範例資料。可在「設定」或上方提示列隨時清除。');
  };

  return (
    <main className={styles.landing}>
      <header className={styles.welcome}>
        <Wordmark size={32} />
        <p className={styles.local}><Lock size={15} aria-hidden="true" /> 只儲存在此瀏覽器，不會自動同步</p>
      </header>
      <div className={styles.message}>
          <h1 className={styles.title}>
            每一筆，都看得<span>清楚。</span>
          </h1>
          <p className={styles.lead}>記下日常開銷，掌握每月收支與預算餘額。</p>
          <div className={styles.welcomeActions}>
            <Button variant="primary" onClick={start} data-testid="onboarding-start">開始使用 <ArrowRight size={17} aria-hidden="true" /></Button>
            <Button onClick={startDemo} data-testid="onboarding-demo">瀏覽範例資料</Button>
          </div>
        </div>

      <SampleWindow today={today} />
    </main>
  );
}
