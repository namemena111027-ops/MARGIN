// Clockwise from noon, in a 200 × 200 viewBox. Keep the exact angular
// allocation even when the arc is too short for two full-size ends.
const mid = 80;
const half = 14;
const outer = mid + half;
const inner = mid - half;
const turn = 2 * Math.PI;

function point(angle: number, radius: number): [number, number] {
  return [100 + radius * Math.sin(angle), 100 - radius * Math.cos(angle)];
}

// Two Beziers per quadrant, fitted to the C outline in polar coordinates.
// The first and last handles run along the tangent of the adjoining arc.
// Endpoints at the same angle share the same computation (no closing seam).
function cap(at: number, reach: number, sign: number) {
  const p = (x: number, y: number) => point(at + x * reach, mid + y * half * sign);
  const handle = (r: number) => {
    const [x, y] = point(at, r);
    const k = .14953 * reach * r;
    return [x + k * Math.cos(at), y + k * Math.sin(at)];
  };
  return [
    'C', handle(mid + sign * half), p(.49253, .99707), p(.7448, .7448),
    'C', p(.99707, .49253), p(1, .14953), p(1, 0),
    'C', p(1, -.14953), p(.99707, -.49253), p(.7448, -.7448),
    'C', p(.49253, -.99707), handle(mid - sign * half), p(0, -1),
  ].join(' ');
}

export function ringSegment(offset: number, share: number) {
  const span = share * turn;
  const angle = (offset + share / 2) * turn;
  const [x, y] = point(angle, mid);
  const marker = { x, y, size: Math.min(14, span * mid - 5) };
  if (share === 1) {
    const circle = (r: number) => `M100,${100-r} A${r} ${r} 0 1 1 100,${100+r} A${r} ${r} 0 1 1 100,${100-r} Z`;
    return { ...marker, d: circle(outer) + circle(inner) };
  }
  const gap = Math.min(.016, span * .06);
  const reach = Math.min(half / mid * 1.06, (span - 2 * gap) * .44);
  const a = offset * turn + gap + reach;
  const b = (offset + share) * turn - gap - reach;
  const long = b - a > Math.PI ? 1 : 0;
  const d = [
    'M', point(a, outer), 'A', outer, outer, 0, long, 1, point(b, outer),
    cap(b, reach, 1), 'A', inner, inner, 0, long, 0, point(a, inner),
    cap(a, -reach, -1), 'Z',
  ].join(' ');
  return { ...marker, d };
}
