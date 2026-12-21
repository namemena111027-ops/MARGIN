export type MotionShare = { share: number; velocity: number };

/** Critically damped response in seconds. Keep velocity on a new target. */
export function advance({ share, velocity }: MotionShare, target: number, dt: number, omega: number): MotionShare {
  const offset = share - target;
  const j = velocity + omega * offset;
  const decay = Math.exp(-omega * dt);
  const next = target + (offset + j * dt) * decay;
  return next <= 0 ? { share: 0, velocity: 0 }
    : { share: next, velocity: (velocity - omega * j * dt) * decay };
}

/** Clockwise, from twelve o'clock. Share boundaries even after rounding. */
export function ringLayout(parts: readonly { share: number }[]) {
  const total = parts.reduce((sum, item) => sum + item.share, 0);
  if (!total) return [];
  let angle = 90;
  return parts.map(({ share }, index) => {
    const startAngle = angle;
    angle = index === parts.length - 1 ? -270 : angle - 360 * share / total;
    return { startAngle, endAngle: angle };
  });
}
