import { Skeleton } from '../components/ui/misc';

export function PageFallback() {
  return (
    <div role="status" aria-busy="true" aria-label="載入中" style={{ display: 'grid', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={104} />
        ))}
      </div>
      <Skeleton height={320} />
    </div>
  );
}
