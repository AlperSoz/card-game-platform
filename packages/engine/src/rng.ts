/**
 * Deterministic 32-bit PRNG utilities (Mulberry32) so match deals and reshuffles
 * are reproducible from a seed and serializable inside MatchState.
 */

export function normalizeSeed(seed: number | string): number {
  if (typeof seed === "number") {
    const uint = seed >>> 0;
    return uint === 0 ? 0x6d2b79f5 : uint;
  }

  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const uint = hash >>> 0;
  return uint === 0 ? 0x6d2b79f5 : uint;
}

export function nextRandom(rngState: number): { value: number; nextState: number } {
  const nextState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(nextState ^ (nextState >>> 15), 1 | nextState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: nextState >>> 0 };
}

export function shuffleCards<T>(
  items: readonly T[],
  rngState: number
): { items: T[]; nextState: number } {
  const result = [...items];
  let state = rngState >>> 0;

  for (let i = result.length - 1; i > 0; i--) {
    const step = nextRandom(state);
    state = step.nextState;
    const j = Math.floor(step.value * (i + 1));
    const current = result[i]!;
    result[i] = result[j]!;
    result[j] = current;
  }

  return { items: result, nextState: state };
}
