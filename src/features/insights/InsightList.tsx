import { ChevronRight, Info, Sparkles, TrendingUp } from 'lucide-react';
import type { Insight, InsightTone } from '../../domain/insights';
import styles from './InsightList.module.css';

const TONE_ICON: Record<InsightTone, typeof Info> = { neutral: Info, positive: Sparkles, attention: TrendingUp };
const TONE_LABEL: Record<InsightTone, string> = { neutral: '資訊', positive: '正向', attention: '留意' };

export function InsightList({ insights, onOpen, limit }: { insights: readonly Insight[]; onOpen: (insight: Insight) => void; limit?: number }) {
  const shown = limit ? insights.slice(0, limit) : insights;
  return (
    <ul className={styles.list} aria-label="資料洞察">
      {shown.map((i) => {
        const Icon = TONE_ICON[i.tone];
        return (
          <li key={i.id}>
            <button type="button" className={styles.item} onClick={() => onOpen(i)} data-testid="insight-item">
              <span className={`${styles.icon} ${styles[`tone-${i.tone}`]}`}>
                <Icon size={15} aria-hidden="true" />
                <span className="sr-only">{TONE_LABEL[i.tone]}：</span>
              </span>
              <span className={styles.text}>{i.text}</span>
              <span className={styles.more}>
                依據
                <ChevronRight size={14} aria-hidden="true" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
