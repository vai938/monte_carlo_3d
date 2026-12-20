import { useController, useSnapshot } from '../app/context';
import { DARTBOARD, ESTIMATORS } from '../sim/estimators';
import { palette } from '../lib/palette';
import { formatInt, formatSmall } from '../lib/format';
import { LogChart, logTicks, type Point } from './LogChart';

const ESTIMATE_DOMAIN: [number, number] = [2.6, 3.7];
const ESTIMATE_TICKS = [2.7, 3.0, 3.3, 3.6].map((v) => ({ value: v, label: v.toFixed(1) }));
const ERROR_DOMAIN: [number, number] = [1e-5, 3];
const ERROR_TICKS = logTicks(-5, 0);

/** Evenly spaced points on a log axis from 1 to max. */
function logGrid(max: number, count = 80): number[] {
  const top = Math.log10(max);
  return Array.from({ length: count + 1 }, (_, i) => 10 ** ((i / count) * top));
}

export function ConvergenceCharts() {
  const controller = useController();
  const { estimatorId, n, target, hits, hits2d } = useSnapshot();
  const estimator = ESTIMATORS[estimatorId];
  const trace = controller.sim.traceWithCurrent();
  const xMax = Math.max(target, n, 10);

  const est3d: Point[] = trace.map((p) => [p.n, estimator.estimate(p.hits, p.n)]);
  const est2d: Point[] = trace.map((p) => [p.n, DARTBOARD.estimate(p.hits2d, p.n)]);
  const err3d: Point[] = est3d.map(([x, y]) => [x, Math.abs(y - Math.PI)]);
  const err2d: Point[] = est2d.map(([x, y]) => [x, Math.abs(y - Math.PI)]);

  const grid = logGrid(xMax);
  const band = grid.map((x) => {
    const s = 1.96 * estimator.expectedSigma(x);
    return [x, Math.PI - s, Math.PI + s] as [number, number, number];
  });
  const sigma3d: Point[] = grid.map((x) => [x, estimator.expectedSigma(x)]);
  const sigma2d: Point[] = grid.map((x) => [x, DARTBOARD.expectedSigma(x)]);

  const latest =
    n > 0
      ? `At n = ${formatInt(n)}: ${estimator.name} estimate ${estimator.estimate(hits, n).toFixed(6)}, 2D dartboard estimate ${DARTBOARD.estimate(hits2d, n).toFixed(6)}.`
      : 'No samples yet.';

  const series = (a: Point[], b: Point[]) => [
    { key: '3D', label: estimator.name, color: palette.hit, points: a, width: 2 },
    { key: '2D', label: DARTBOARD.name, color: palette.dartboard, points: b, width: 1.5 },
  ];

  return (
    <section className="charts" aria-labelledby="charts-heading">
      <div className="charts-head">
        <h2 id="charts-heading">Convergence</h2>
        <ul className="legend">
          <li>
            <i className="legend-line" style={{ background: palette.hit }} />
            {estimator.name} (3D)
          </li>
          <li>
            <i className="legend-line" style={{ background: palette.dartboard }} />
            2D dartboard, same n
          </li>
          <li>
            <i className="legend-dash" style={{ color: palette.reference }} />
            True value of π
          </li>
          <li>
            <i className="legend-band" />
            Expected spread for the 3D estimator
          </li>
        </ul>
      </div>

      <div className="charts-grid">
        <figure className="chart-figure">
          <LogChart
            title="Estimate of π against number of samples"
            description={`Logarithmic sample axis. The shaded band is π ± 1.96 standard deviations of the 3D estimator. ${latest}`}
            xMax={xMax}
            yScale="linear"
            yDomain={ESTIMATE_DOMAIN}
            yTicks={ESTIMATE_TICKS}
            series={series(est3d, est2d)}
            band={{ color: palette.hit, points: band }}
            reference={{ y: Math.PI, label: 'π', color: palette.reference }}
            formatValue={(y) => (Number.isFinite(y) ? y.toFixed(6) : '–')}
          />
          <figcaption>
            <span className="fig-number">Fig. 2</span> Running estimate against samples drawn. The band is where 95 % of
            runs of the 3D estimator should fall.
          </figcaption>
        </figure>

        <figure className="chart-figure">
          <LogChart
            title="Absolute error against number of samples"
            description={`Both axes logarithmic. Dotted lines show the expected standard deviation of each estimator, falling as one over the square root of n. ${latest}`}
            xMax={xMax}
            yScale="log"
            yDomain={ERROR_DOMAIN}
            yTicks={ERROR_TICKS}
            series={series(err3d, err2d)}
            guides={[
              { key: 's3', label: 'Expected σ, 3D', color: palette.hit, points: sigma3d, width: 1.25, dash: '2 4' },
              { key: 's2', label: 'Expected σ, 2D', color: palette.dartboard, points: sigma2d, width: 1.25, dash: '2 4' },
            ]}
            formatValue={(y) => formatSmall(y)}
          />
          <figcaption>
            <span className="fig-number">Fig. 3</span> Absolute error |estimate − π| on log–log axes. Dotted lines are each
            estimator&rsquo;s expected standard deviation, which falls as 1/√n.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
