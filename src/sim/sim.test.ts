import { describe, expect, it } from 'vitest';
import { createRng } from './rng';
import {
  DARTBOARD,
  ESTIMATORS,
  ESTIMATOR_ORDER,
  ICOSAHEDRON,
  ICOSAHEDRON_VOLUME,
  OCTAHEDRON,
  OCTAHEDRON_VOLUME,
} from './estimators';
import { Simulation, checkpointStride } from './engine';
import { traceToCsv } from './csv';

describe('rng', () => {
  it('is reproducible for a given seed and stays in [0, 1)', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 10_000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  it('has a mean close to 1/2', () => {
    const rng = createRng(7);
    let sum = 0;
    const n = 200_000;
    for (let i = 0; i < n; i++) sum += rng();
    // σ of the mean is 1/sqrt(12n) ≈ 6.5e-4
    expect(Math.abs(sum / n - 0.5)).toBeLessThan(0.003);
  });
});

describe('polyhedra', () => {
  it('builds a regular octahedron with the closed-form volume', () => {
    expect(OCTAHEDRON.vertices).toHaveLength(6);
    expect(OCTAHEDRON.edges).toHaveLength(12);
    expect(OCTAHEDRON.faces).toHaveLength(8);
    expect(OCTAHEDRON.volume).toBeCloseTo(OCTAHEDRON_VOLUME, 12);
  });

  it('builds a regular icosahedron with the closed-form volume', () => {
    expect(ICOSAHEDRON.vertices).toHaveLength(12);
    expect(ICOSAHEDRON.edges).toHaveLength(30);
    expect(ICOSAHEDRON.faces).toHaveLength(20);
    expect(ICOSAHEDRON.volume).toBeCloseTo(ICOSAHEDRON_VOLUME, 12);
    expect(ICOSAHEDRON.volume).toBeCloseTo(2.53615, 5);
    for (const v of ICOSAHEDRON.vertices) expect(Math.hypot(...v)).toBeCloseTo(1, 12);
  });

  it('classifies vertices as inside and points beyond the faces as outside', () => {
    const ico = ESTIMATORS.icosahedron;
    for (const v of ICOSAHEDRON.vertices) {
      expect(ico.inside(v[0] * 0.999, v[1] * 0.999, v[2] * 0.999)).toBe(true);
    }
    for (const f of ICOSAHEDRON.faces) {
      const d = f.offset * 1.001;
      expect(ico.inside(f.normal[0] * d, f.normal[1] * d, f.normal[2] * d)).toBe(false);
    }
    expect(ico.inside(0, 0, 0)).toBe(true);
  });
});

describe('estimators', () => {
  it('match the expected hit probabilities', () => {
    // Using the true probability, each estimator must return π exactly.
    const n = 1_000_000;
    expect(ESTIMATORS.sphere.estimate((Math.PI / 6) * n, n)).toBeCloseTo(Math.PI, 12);
    expect(ESTIMATORS.octahedron.estimate(n / Math.PI, n)).toBeCloseTo(Math.PI, 12);
    const pIco = ICOSAHEDRON.volume / ((4 / 3) * Math.PI);
    expect(ESTIMATORS.icosahedron.estimate(pIco * n, n)).toBeCloseTo(Math.PI, 12);
    expect(DARTBOARD.estimate((Math.PI / 4) * n, n)).toBeCloseTo(Math.PI, 12);
  });

  it('return NaN where the estimate is undefined', () => {
    expect(ESTIMATORS.sphere.estimate(0, 0)).toBeNaN();
    expect(ESTIMATORS.octahedron.estimate(0, 10)).toBeNaN();
  });

  it.each(ESTIMATOR_ORDER)('%s converges to π within 4σ at n = 400 000', (id) => {
    const sim = new Simulation(id, 20240326, 0);
    const n = 400_000;
    sim.step(n);
    const est = sim.estimator.estimate(sim.hits, sim.n);
    const sigma = sim.estimator.expectedSigma(n);
    expect(Math.abs(est - Math.PI)).toBeLessThan(4 * sigma);
    expect(sim.estimator.standardError(sim.hits, sim.n)).toBeCloseTo(sigma, 3);

    const est2d = DARTBOARD.estimate(sim.hits2d, sim.n);
    expect(Math.abs(est2d - Math.PI)).toBeLessThan(4 * DARTBOARD.expectedSigma(n));
  });

  it('sample uniformly inside their bounding region', () => {
    const rng = createRng(1);
    const out = new Float64Array(3);
    const ball = ESTIMATORS.octahedron;
    let outerShell = 0;
    const n = 100_000;
    for (let i = 0; i < n; i++) {
      ball.sample(rng, out);
      const r = Math.hypot(out[0], out[1], out[2]);
      expect(r).toBeLessThanOrEqual(1);
      if (r > Math.cbrt(0.5)) outerShell++;
    }
    // Uniform in the ball means half the points lie beyond r = 0.5^(1/3).
    expect(Math.abs(outerShell / n - 0.5)).toBeLessThan(0.01);
  });
});

describe('simulation', () => {
  it('is independent of how samples are batched', () => {
    const a = new Simulation('icosahedron', 99, 1000);
    const b = new Simulation('icosahedron', 99, 1000);
    a.step(5000);
    for (let i = 0; i < 50; i++) b.step(100);
    expect(b.hits).toBe(a.hits);
    expect(b.hits2d).toBe(a.hits2d);
    expect(Array.from(b.positions)).toEqual(Array.from(a.positions));
    expect(b.trace).toEqual(a.trace);
  });

  it('respects the sample limit and stores at most `capacity` points', () => {
    const sim = new Simulation('sphere', 3, 50);
    expect(sim.step(1000, 120)).toBe(120);
    expect(sim.n).toBe(120);
    expect(sim.stored).toBe(50);
    expect(sim.step(10, 120)).toBe(0);
  });

  it('records checkpoints at log-even spacing', () => {
    expect(checkpointStride(1)).toBe(1);
    expect(checkpointStride(99)).toBe(1);
    expect(checkpointStride(100)).toBe(10);
    expect(checkpointStride(25_000)).toBe(1000);
    const sim = new Simulation('sphere', 5, 0);
    sim.step(1_000_000);
    expect(sim.trace[0].n).toBe(1);
    expect(sim.trace[sim.trace.length - 1].n).toBe(1_000_000);
    expect(sim.trace.length).toBe(99 + 4 * 90 + 1);
  });

  it('exports a CSV row per checkpoint', () => {
    const sim = new Simulation('sphere', 11, 0);
    sim.step(250);
    const lines = traceToCsv(sim).trim().split('\n');
    expect(lines[0]).toBe(
      'estimator,seed,n,hits_3d,pi_3d,abs_error_3d,std_error_3d,hits_2d,pi_2d,abs_error_2d,std_error_2d',
    );
    expect(lines.length - 1).toBe(sim.trace.length);
    const last = lines[lines.length - 1].split(',');
    expect(last[0]).toBe('sphere');
    expect(Number(last[2])).toBe(250);
    expect(Number(last[4])).toBeCloseTo((6 * sim.hits) / 250, 12);
  });
});
