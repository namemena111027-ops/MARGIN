/** Collision-resistant IDs. Uses crypto.randomUUID when available. */
export function newId(prefix: string): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return `${prefix}_${c.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function nowTimestamp(): string {
  return new Date().toISOString();
}
