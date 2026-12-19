import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, IconButton } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { monthOf, parseMonth } from '../domain/dates';
import { useAppData } from '../store/store';
import { ui, useUI } from '../store/ui';
import styles from './MonthPicker.module.css';

export function MonthPicker({ open, onClose }: {open: boolean; onClose: () => void}) {
  const month = useUI(s => s.month);
  const today = useUI(s => s.today);
  const choose = (key: string) => { ui.selectMonth(key); onClose(); };
  return (
    <Modal title="選擇月份" size="sm" open={open} onClose={onClose}
      footer={<Button variant="primary" block onClick={() => choose(monthOf(today))}>回到本月</Button>}>
      <Months key={month} month={month} choose={choose} />
    </Modal>
  );
}

function Months({ month, choose }: { month: string; choose: (month: string) => void }) {
  const transactions = useAppData(s => s.transactions);
  const [year, setYear] = useState(parseMonth(month).year);
  const counts = useMemo(() => {
    const map = new Map<string,number>();
    for (const t of transactions) {
      const key = monthOf(t.date);
      map.set(key,(map.get(key) ?? 0) + 1);
    }
    return map;
  }, [transactions]);
  return (
    <>
      <div className={styles.year}>
        <IconButton label="前一年" disabled={year <= 1001} onClick={() => setYear(year - 1)}><ChevronLeft /></IconButton>
        <strong aria-live="polite">{year} 年</strong>
        <IconButton label="後一年" disabled={year >= 9998} onClick={() => setYear(year + 1)}><ChevronRight /></IconButton>
      </div>
      <div className={styles.months} key={year}>
        {Array.from({length:12}, (_,i) => {
          const key = `${year}-${String(i + 1).padStart(2,'0')}`;
          const count = counts.get(key) ?? 0;
          return <button key={key} type="button" aria-pressed={month === key}
            onClick={() => choose(key)}>{i + 1} 月<small>{count ? `${count} 筆` : '無交易'}</small></button>;
        })}
      </div>
    </>
  );
}
