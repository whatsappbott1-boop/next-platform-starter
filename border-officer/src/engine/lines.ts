import { createRng, hashSeed } from './rng';

/** Hands out lines so that the same one does not come back soon. */
export interface LineDeck {
  draw(pool: string, lines: readonly string[]): string;
}

/**
 * Every pool is shuffled once per career and dealt in that order. A shift starts half a deck
 * after the one before, and nothing repeats within a shift while there are lines left.
 */
export function createLineDeck(seed: number, turn: number): LineDeck {
  const used = new Map<string, number>();
  return {
    draw: (pool, lines) => {
      const count = used.get(pool) ?? 0;
      used.set(pool, count + 1);
      const order = createRng(hashSeed('lines', seed, pool)).shuffle(lines);
      const line = order[(turn * Math.ceil(lines.length / 2) + count) % lines.length];
      if (line === undefined) throw new Error(`Content error: no lines in "${pool}"`);
      return line;
    },
  };
}
