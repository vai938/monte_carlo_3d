import { createRng, type Rng } from './rng';
import { DARTBOARD, ESTIMATORS, type Estimator, type EstimatorId } from './estimators';

/** One recorded point on the convergence trace. Everything else is derived from these counts. */
export interface TracePoint {
  n: number;
  hits: number;
  hits2d: number;
}

/**
 * Checkpoint spacing: every sample up to 100, then 90 evenly spaced
 * checkpoints per decade (every 10 up to 1 000, every 100 up to 10 000, ...).
 * That keeps the trace a few hundred rows long even for millions of samples,
 * and evenly spread on the logarithmic axes the charts use.
 */
export function checkpointStride(n: number): number {
  if (n < 100) return 1;
  return 10 ** (Math.floor(Math.log10(n)) - 1);
}

/** Seed offset for the 2D stream, so the 3D and 2D runs are independent but both reproducible. */
const DARTBOARD_STREAM = 0x5bd1e995;

/**
 * A single Monte Carlo run: a 3D estimator plus the 2D dartboard on an
 * independent stream, advanced in lock-step so both always have the same n.
 */
export class Simulation {
  readonly estimator: Estimator;
  readonly seed: number;
  /** How many sampled points are kept for display. Sampling continues past it. */
  readonly capacity: number;
  readonly positions: Float32Array;
  readonly insideFlags: Uint8Array;
  readonly trace: TracePoint[] = [];

  n = 0;
  hits = 0;
  hits2d = 0;

  private readonly rng: Rng;
  private readonly rng2d: Rng;
  private readonly scratch = new Float64Array(3);
  private nextCheckpoint = 1;

  constructor(estimatorId: EstimatorId, seed: number, capacity: number) {
    this.estimator = ESTIMATORS[estimatorId];
    this.seed = seed >>> 0;
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.insideFlags = new Uint8Array(capacity);
    this.rng = createRng(this.seed);
    this.rng2d = createRng((this.seed ^ DARTBOARD_STREAM) >>> 0);
  }

  /** Number of points currently stored for display. */
  get stored(): number {
    return Math.min(this.n, this.capacity);
  }

  /** Draws up to `count` samples without exceeding `limit` in total. Returns how many were drawn. */
  step(count: number, limit = Infinity): number {
    const todo = Math.max(0, Math.min(count, limit - this.n));
    const { estimator, rng, rng2d, scratch, positions, insideFlags, capacity } = this;

    for (let i = 0; i < todo; i++) {
      estimator.sample(rng, scratch);
      const x = scratch[0];
      const y = scratch[1];
      const z = scratch[2];
      const hit = estimator.inside(x, y, z);
      if (hit) this.hits++;
      if (DARTBOARD.hit(rng2d)) this.hits2d++;

      const index = this.n;
      if (index < capacity) {
        positions[index * 3] = x;
        positions[index * 3 + 1] = y;
        positions[index * 3 + 2] = z;
        insideFlags[index] = hit ? 1 : 0;
      }
      this.n = index + 1;

      if (this.n === this.nextCheckpoint) {
        this.trace.push({ n: this.n, hits: this.hits, hits2d: this.hits2d });
        this.nextCheckpoint = this.n + checkpointStride(this.n);
      }
    }
    return todo;
  }

  /** The trace with the current state appended if it falls between checkpoints. */
  traceWithCurrent(): TracePoint[] {
    const last = this.trace[this.trace.length - 1];
    if (this.n === 0 || (last && last.n === this.n)) return this.trace;
    return [...this.trace, { n: this.n, hits: this.hits, hits2d: this.hits2d }];
  }
}
