import { Simulation } from '../sim/engine';
import type { EstimatorId } from '../sim/estimators';
import { randomSeed } from '../sim/rng';

export type RunStatus = 'idle' | 'running' | 'paused' | 'done';

/** Samples drawn per animation frame at each speed setting. */
export const SPEEDS = [1, 3, 10, 30, 100, 300, 1_000, 3_000, 10_000, 30_000] as const;
export const DEFAULT_SPEED_INDEX = 5;

export const SAMPLE_PRESETS = [1_000, 10_000, 100_000, 1_000_000] as const;
export const MIN_TARGET = 10;
export const MAX_TARGET = 10_000_000;
export const DEFAULT_TARGET = 100_000;

/** Points kept for drawing. Sampling continues beyond this; only the drawing stops. */
export const DISPLAY_CAPACITY = 200_000;

export interface Snapshot {
  status: RunStatus;
  estimatorId: EstimatorId;
  seed: number;
  target: number;
  speedIndex: number;
  n: number;
  hits: number;
  hits2d: number;
  /** Increments whenever a new run (new Simulation) is created. */
  runId: number;
}

/**
 * Owns the current Simulation and the animation-frame loop. React reads it
 * through useSyncExternalStore; the 3D view reads `sim` directly every frame.
 */
export class SimulationController {
  sim: Simulation;
  private status: RunStatus = 'idle';
  private target = DEFAULT_TARGET;
  private speedIndex = DEFAULT_SPEED_INDEX;
  private runId = 0;
  private frame = 0;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot;

  constructor(estimatorId: EstimatorId = 'sphere', seed = randomSeed()) {
    this.sim = new Simulation(estimatorId, seed, DISPLAY_CAPACITY);
    this.snapshot = this.makeSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  start(): void {
    if (this.status === 'running') return;
    if (this.status === 'done') this.newRun(randomSeed());
    this.status = 'running';
    this.emit();
    this.frame = requestAnimationFrame(this.tick);
  }

  pause(): void {
    if (this.status !== 'running') return;
    cancelAnimationFrame(this.frame);
    this.status = 'paused';
    this.emit();
  }

  toggle(): void {
    if (this.status === 'running') this.pause();
    else this.start();
  }

  /** Clears the run, keeping estimator and seed so it can be replayed exactly. */
  reset(seed = this.sim.seed): void {
    cancelAnimationFrame(this.frame);
    this.newRun(seed);
    this.status = 'idle';
    this.emit();
  }

  setEstimator(id: EstimatorId): void {
    if (id === this.sim.estimator.id) return;
    cancelAnimationFrame(this.frame);
    this.sim = new Simulation(id, this.sim.seed, DISPLAY_CAPACITY);
    this.runId++;
    this.status = 'idle';
    this.emit();
  }

  setSeed(seed: number): void {
    this.reset(seed >>> 0);
  }

  setTarget(target: number): void {
    this.target = Math.round(Math.min(MAX_TARGET, Math.max(MIN_TARGET, target)));
    const reached = this.sim.n >= this.target;
    if (reached && this.status !== 'idle') {
      cancelAnimationFrame(this.frame);
      this.status = 'done';
    } else if (!reached && this.status === 'done') {
      this.status = 'paused';
    }
    this.emit();
  }

  setSpeed(index: number): void {
    this.speedIndex = Math.min(SPEEDS.length - 1, Math.max(0, Math.round(index)));
    this.emit();
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.listeners.clear();
  }

  private tick = (): void => {
    if (this.status !== 'running') return;
    this.sim.step(SPEEDS[this.speedIndex], this.target);
    if (this.sim.n >= this.target) this.status = 'done';
    this.emit();
    if (this.status === 'running') this.frame = requestAnimationFrame(this.tick);
  };

  private newRun(seed: number): void {
    this.sim = new Simulation(this.sim.estimator.id, seed, DISPLAY_CAPACITY);
    this.runId++;
  }

  private makeSnapshot(): Snapshot {
    const { sim } = this;
    return {
      status: this.status,
      estimatorId: sim.estimator.id,
      seed: sim.seed,
      target: this.target,
      speedIndex: this.speedIndex,
      n: sim.n,
      hits: sim.hits,
      hits2d: sim.hits2d,
      runId: this.runId,
    };
  }

  private emit(): void {
    this.snapshot = this.makeSnapshot();
    this.listeners.forEach((listener) => listener());
  }
}
