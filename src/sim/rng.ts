/**
 * Seeded pseudo-random number generation.
 *
 * sfc32 (Chris Doty-Humphrey's Small Fast Counting generator) has 128 bits of
 * state and passes PractRand/BigCrush, which is plenty for tens of millions of
 * draws. The state is expanded from a single 32-bit seed with splitmix32 so the
 * same seed always reproduces the same run, independent of how the samples are
 * batched across animation frames.
 */

export type Rng = () => number;

const UINT32 = 4294967296; // 2^32

function splitmix32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x9e3779b9) >>> 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

/** Returns a generator of uniform doubles in [0, 1). */
export function createRng(seed: number): Rng {
  const init = splitmix32(seed);
  let a = init();
  let b = init();
  let c = init();
  let d = init();

  const next: Rng = () => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return (t >>> 0) / UINT32;
  };

  // Discard the first few outputs so nearby seeds decorrelate fully.
  for (let i = 0; i < 12; i++) next();
  return next;
}

/** A fresh 32-bit seed for a new run. Uses the platform CSPRNG when present. */
export function randomSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    return crypto.getRandomValues(new Uint32Array(1))[0];
  }
  return Math.floor(Math.random() * UINT32) >>> 0;
}

export const MAX_SEED = UINT32 - 1;
