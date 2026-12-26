/**
 * Deterministic seeded PRNG (mulberry32) and utility functions.
 * Every call to createRng(seed) with the same seed produces the same sequence.
 */

export interface SeededRng {
  /** Returns a float in [0, 1) */
  next(): number;
  /** Returns an integer in [min, max] inclusive */
  int(min: number, max: number): number;
  /** Picks a random element from an array */
  pick<T>(arr: readonly T[]): T;
  /** Shuffles an array in place (Fisher-Yates) and returns it */
  shuffle<T>(arr: T[]): T[];
  /** Picks from weighted options: [{value, weight}] */
  weighted<T>(options: readonly { value: T; weight: number }[]): T;
  /** Returns true with the given probability (0–1) */
  chance(probability: number): boolean;
  /** Returns a float in [min, max) */
  float(min: number, max: number): number;
}

function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed: number): SeededRng {
  const raw = mulberry32(seed);

  const rng: SeededRng = {
    next: raw,

    int(min, max) {
      return Math.floor(raw() * (max - min + 1)) + min;
    },

    pick<T>(arr: readonly T[]): T {
      return arr[Math.floor(raw() * arr.length)] as T;
    },

    shuffle<T>(arr: T[]): T[] {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(raw() * (i + 1));
        [arr[i], arr[j]] = [arr[j] as T, arr[i] as T];
      }
      return arr;
    },

    weighted<T>(options: readonly { value: T; weight: number }[]): T {
      const total = options.reduce((sum, o) => sum + o.weight, 0);
      let r = raw() * total;
      for (const opt of options) {
        r -= opt.weight;
        if (r <= 0) return opt.value;
      }
      return options[options.length - 1]!.value;
    },

    chance(probability) {
      return raw() < probability;
    },

    float(min, max) {
      return raw() * (max - min) + min;
    },
  };

  return rng;
}
