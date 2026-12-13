/**
 * A seeded random generator: numbers in `[0, 1)`, the same ones for the same
 * seed → runs that repeat, tests with exact answers. Mulberry32: small and
 * fast, its whole state one 32-bit integer.
 */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
