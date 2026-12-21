import { describe, expect, it } from 'vitest';
import { advance, ringLayout } from './ring';

describe('spending sectors', () => {
  it.each([.000001, .013, .12, .5, .75, .99999])('preserves %s of the circumference', share => {
    const [a,b] = ringLayout([{share}, {share: 1 - share}]);
    expect(a!.startAngle).toBe(90);
    expect(a!.endAngle).toBeCloseTo(90 - 360 * share, 9);
    expect(b!.startAngle).toBe(a!.endAngle);
    expect(b!.endAngle).toBe(-270);
  });
  it('keeps a single full circle and skips empty data', () => {
    expect(ringLayout([{share: 1}])).toEqual([{startAngle:90,endAngle:-270}]);
    expect(ringLayout([])).toEqual([]);
  });
  it('changes direction without resetting the current angle or speed', () => {
    const first = advance({share:.2, velocity:0}, .9, .05, 20);
    expect(first.velocity).toBeGreaterThan(0);
    const next = advance(first, .1, 0, 20);
    expect(next.share).toBeCloseTo(first.share, 10);
    expect(next.velocity).toBeCloseTo(first.velocity, 10);
    const last = advance(next, .1, .5, 20);
    expect(last.share).toBeCloseTo(.1, 3);
    expect(last.velocity).toBeLessThan(0);
  });
});
