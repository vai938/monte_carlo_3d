# Monte Carlo π in 3D

An interactive Monte Carlo estimator of π. It draws random points in three dimensions, shows each one in a three.js view as inside or outside a target body, and plots how the estimate converges next to the classic 2D dartboard method.

Live: https://montecarlo3d.vercel.app

## Paper

Verma, M., Thapliyal, V., Mishra, A., & Rani, S. (2024). *Efficacy of 3D Monte Carlo Simulations vis-à-vis 2D in the Estimation of Pi: A Multifaceted Approach.* International Journal of Applied and Computational Mathematics, 10(2), 87. https://doi.org/10.1007/s40819-024-01708-6

The paper compares Monte Carlo estimates of π from a 3D sampling geometry with the 2D method, using repeated runs at increasing sample sizes. This site is an interactive companion to that work. It is not the code used to produce the paper's results.

## Method

Each estimator draws `n` points uniformly from a region whose volume is known without reference to π, counts the `k` that land inside a target body, and inverts the expected hit fraction.

| Estimator | Sampling region | Target | P(hit) | Estimate | σ per sample |
|---|---|---|---|---|---|
| Sphere in cube (the original site's estimator) | cube [−1, 1]³ | unit sphere | π/6 | 6k/n | ≈ 3.00 |
| Octahedron in sphere | unit ball | inscribed regular octahedron, V = 4/3 | 1/π | n/k | ≈ 4.60 |
| Icosahedron in sphere | unit ball | inscribed regular icosahedron, V ≈ 2.53615 | V/(4π/3) | 1.90211 · n/k | ≈ 2.54 |
| 2D dartboard (comparison) | square [−1, 1]² | unit disc | π/4 | 4k/n | ≈ 1.64 |

The standard deviation of each estimate is the per-sample σ divided by √n, so one more correct decimal place takes about 100 times more samples.

- Points in the unit ball come from rejection sampling in the cube. No trigonometric transform is used, because that would bring π into the sampling.
- The octahedron and icosahedron estimators are additions in this tool. They are ratio estimators, so they carry a small bias at low `n`, and their standard error is a delta-method approximation.
- Every 3D sample is paired with a 2D sample from an independent random stream, so both curves share the same `n`.
- Random numbers come from sfc32, seeded through splitmix32. The same seed and estimator reproduce the same run at any speed.

### Changes from the original version

The 2022 version sampled integer coordinates on a 401 × 401 × 401 lattice and tested `dist < 200`. That lattice has 33,507,735 interior points out of 64,481,201, so its expected estimate is 6 × 33,507,735 / 64,481,201 ≈ 3.11791, about 0.0237 below π. It cannot converge to π however many samples are drawn. This version samples continuous coordinates.

The original also drew a separate random point for display instead of the sampled point. Inside points were placed at a random radius, which bunches them towards the centre, and outside points could appear inside the sphere. The view now shows the actual samples.

## Features

- Live three.js view of the sampled points. The position buffer wraps the simulation's own `Float32Array`, and each frame uploads only the new range. Drawing stops at the first 200,000 points; sampling continues past that.
- Run, pause, resume, reset, sample count (10 to 10,000,000), speed (1 to 30,000 points per frame) and a reproducible seed.
- A readout of the estimate, absolute error, standard error and hit count, plus the 2D estimate at the same `n`. Digits that agree with π are shown darker.
- Convergence charts in SVG: the estimate against `n` with the expected 95 % band, and the absolute error on log–log axes with each estimator's expected 1/√n line.
- CSV export of the convergence trace. Columns: `estimator, seed, n, hits_3d, pi_3d, abs_error_3d, std_error_3d, hits_2d, pi_2d, abs_error_2d, std_error_2d`. Rows are recorded for every sample up to 100, then at 90 evenly spaced points per decade.
- Keyboard support: every control works from the keyboard. With the 3D view focused, the arrow keys rotate it and `+`/`−` zoom.
- Accessibility: visible focus styles, `prefers-reduced-motion` respected (no auto-rotation), and a flat 2D projection if WebGL is unavailable.

## Running locally

Requires Node.js 20 or later.

```bash
npm ci
npm run dev        # development server
npm test           # unit tests for the sampler, estimators and CSV export
npm run build      # type-check and production build into dist/
npm run preview    # serve dist/ on http://localhost:5101
```

## Structure

```
src/
  sim/              Framework-free simulation code
    rng.ts            seeded sfc32 generator
    estimators.ts     sampling regions, inside tests, estimates and errors; polyhedra built from vertices
    engine.ts         Simulation: batched sampling, point buffer, convergence checkpoints
    csv.ts            trace export
    sim.test.ts       Vitest tests (volumes, convergence, reproducibility, CSV)
  app/
    controller.ts     animation-frame run loop and settings, exposed as an external store
    context.tsx       React bindings (useSyncExternalStore), reduced-motion hook
  scene/
    SampleScene.ts    three.js scene: point shader, wireframes, orbit and keyboard controls
  components/       React UI: 3D view and WebGL fallback, readout, controls, charts, method notes
  lib/              formatting helpers and the shared colour palette
  styles.css
```

Deployment is a static Vite build. `vercel.json` sets the Vite framework preset, `npm run build`, and `dist` as the output directory.
