import { DARTBOARD } from './estimators';
import type { Simulation } from './engine';

const COLUMNS = [
  'estimator',
  'seed',
  'n',
  'hits_3d',
  'pi_3d',
  'abs_error_3d',
  'std_error_3d',
  'hits_2d',
  'pi_2d',
  'abs_error_2d',
  'std_error_2d',
] as const;

function num(value: number): string {
  return Number.isFinite(value) ? String(value) : '';
}

/** Convergence trace as CSV, one row per checkpoint. Undefined values are left empty. */
export function traceToCsv(sim: Simulation): string {
  const { estimator, seed } = sim;
  const rows = sim.traceWithCurrent().map(({ n, hits, hits2d }) => {
    const pi3 = estimator.estimate(hits, n);
    const pi2 = DARTBOARD.estimate(hits2d, n);
    return [
      estimator.id,
      String(seed),
      String(n),
      String(hits),
      num(pi3),
      num(Math.abs(pi3 - Math.PI)),
      num(estimator.standardError(hits, n)),
      String(hits2d),
      num(pi2),
      num(Math.abs(pi2 - Math.PI)),
      num(DARTBOARD.standardError(hits2d, n)),
    ].join(',');
  });
  return [COLUMNS.join(','), ...rows].join('\n') + '\n';
}

export function csvFilename(sim: Simulation): string {
  return `monte-carlo-pi_${sim.estimator.id}_seed-${sim.seed}_n-${sim.n}.csv`;
}

export function downloadCsv(sim: Simulation): void {
  const blob = new Blob([traceToCsv(sim)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = csvFilename(sim);
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before revoking.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
