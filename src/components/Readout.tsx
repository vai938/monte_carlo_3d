import type { ReactNode } from 'react';
import { useSnapshot } from '../app/context';
import { DARTBOARD, ESTIMATORS } from '../sim/estimators';
import { formatInt, formatSmall, matchingPrefix } from '../lib/format';

const DECIMALS = 6;

function statusLine(status: string, n: number, target: number, estimate: string, error: string): string {
  switch (status) {
    case 'running':
      return 'Sampling';
    case 'paused':
      return `Paused at n = ${formatInt(n)}. Estimate ${estimate}, error ${error}.`;
    case 'done':
      return `Finished ${formatInt(target)} samples. Estimate ${estimate}, error ${error}.`;
    default:
      return n === 0 ? 'Ready' : '';
  }
}

/** `actions` renders directly under the estimate, so Run stays on the first screen. */
export function Readout({ actions }: { actions?: ReactNode }) {
  const { estimatorId, n, hits, hits2d, target, status } = useSnapshot();
  const estimator = ESTIMATORS[estimatorId];

  const estimate = estimator.estimate(hits, n);
  const hasEstimate = Number.isFinite(estimate);
  const formatted = hasEstimate ? estimate.toFixed(DECIMALS) : '';
  const matched = hasEstimate ? matchingPrefix(formatted) : 0;
  const matchedDecimals = Math.max(0, matched - 2);
  const error = Math.abs(estimate - Math.PI);
  const sigma = estimator.standardError(hits, n);

  const estimate2d = DARTBOARD.estimate(hits2d, n);
  const error2d = Math.abs(estimate2d - Math.PI);
  const progress = Math.min(1, n / target);

  return (
    <section className="readout" aria-labelledby="readout-heading">
      <h2 id="readout-heading" className="visually-hidden">
        Current estimate
      </h2>

      <div className="estimate">
        {hasEstimate && (
          <span className="estimate-symbol" aria-hidden="true">
            π ≈
          </span>
        )}
        {hasEstimate ? (
          <output className="estimate-value" aria-label={`Estimate of pi: ${formatted}`}>
            <span className="digits-match">{formatted.slice(0, matched)}</span>
            <span className="digits-rest">{formatted.slice(matched)}</span>
          </output>
        ) : (
          <output className="estimate-value estimate-empty">
            {n === 0 ? 'Press Run to start sampling' : 'Waiting for the first hit'}
          </output>
        )}
      </div>
      <p className="estimate-note">
        {hasEstimate
          ? matchedDecimals === 0
            ? 'No decimal places match π = 3.141593… yet'
            : matchedDecimals === 1
              ? 'First decimal place matches π = 3.141593…'
              : `First ${matchedDecimals} decimal places match π = 3.141593…`
          : `${estimator.name}, ${estimator.formula}`}
      </p>

      <div className="progress">
        <div className="progress-track" aria-hidden="true">
          <div className="progress-fill" style={{ transform: `scaleX(${progress})` }} />
        </div>
        <span className="progress-label">
          {formatInt(n)} of {formatInt(target)} samples
        </span>
      </div>

      {actions}

      <dl className="figures">
        <div>
          <dt>Absolute error</dt>
          <dd>{hasEstimate ? formatSmall(error) : '–'}</dd>
        </div>
        <div>
          <dt>Standard error</dt>
          <dd>{Number.isFinite(sigma) ? `± ${formatSmall(sigma, 2)}` : '–'}</dd>
        </div>
        <div className="figures-count">
          <dt>Inside / drawn</dt>
          <dd>
            {formatInt(hits)} / {formatInt(n)}
          </dd>
        </div>
        <div className="figures-2d">
          <dt>2D dartboard, same n</dt>
          <dd>
            {Number.isFinite(estimate2d) ? estimate2d.toFixed(DECIMALS) : '–'}
            {Number.isFinite(estimate2d) && <span className="figures-sub"> error {formatSmall(error2d)}</span>}
          </dd>
        </div>
      </dl>

      <p className="visually-hidden" aria-live="polite">
        {statusLine(status, n, target, formatted, hasEstimate ? formatSmall(error) : 'undefined')}
      </p>
    </section>
  );
}
