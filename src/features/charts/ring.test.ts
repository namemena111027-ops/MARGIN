import { describe, expect, it } from 'vitest';
import { ringSegment } from './ring';

describe('continuous spending arcs', () => {
  it.each([.000001, .013, .12, .5, .75, .99999])('has two curved caps at %s', share => {
    const { d, x, y } = ringSegment(1 - share, share);
    expect(d).not.toMatch(/[LHV]|NaN|Infinity/);
    expect(d.match(/C/g)).toHaveLength(8);
    expect(d.match(/A/g)).toHaveLength(2);
    expect(Math.hypot(x - 100, y - 100)).toBeCloseTo(80);
    expect(d.split(' ').at(-2)).toEqual(d.split(' ')[1]);
  });
  it('a single category is a closed annulus without a seam', () => {
    const { d } = ringSegment(0, 1);
    expect(d).not.toMatch(/[LHVC]/);
    expect(d.match(/A/g)).toHaveLength(4);
    expect(d.match(/Z/g)).toHaveLength(2);
  });
});
