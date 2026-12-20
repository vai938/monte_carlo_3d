import { useEffect, useId, useState, type FormEvent } from 'react';
import { useController, useSnapshot } from '../app/context';
import { MAX_TARGET, MIN_TARGET, SAMPLE_PRESETS, SPEEDS } from '../app/controller';
import { ESTIMATORS, ESTIMATOR_ORDER, type EstimatorId } from '../sim/estimators';
import { MAX_SEED, randomSeed } from '../sim/rng';
import { downloadCsv } from '../sim/csv';
import { formatInt, superscript } from '../lib/format';

function parseCount(text: string): number {
  return Number(text.replace(/[,\s_]/g, ''));
}

function presetLabel(value: number): string {
  return `10${superscript(Math.log10(value))}`;
}

/** Text field that only commits on Enter or blur, with inline validation. */
function useCommittedField(value: number, validate: (n: number) => string | null, commit: (n: number) => void) {
  const [text, setText] = useState(String(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setText(String(value));
    setError(null);
  }, [value]);

  const submit = () => {
    const parsed = parseCount(text);
    const problem = validate(parsed);
    setError(problem);
    if (!problem && parsed !== value) commit(parsed);
  };
  return { text, setText, error, submit };
}

export function Controls() {
  const controller = useController();
  const { estimatorId, seed, target, speedIndex } = useSnapshot();
  const ids = { samples: useId(), samplesError: useId(), speed: useId(), seed: useId(), seedError: useId() };

  const samples = useCommittedField(
    target,
    (v) =>
      Number.isInteger(v) && v >= MIN_TARGET && v <= MAX_TARGET
        ? null
        : `Enter a whole number from ${formatInt(MIN_TARGET)} to ${formatInt(MAX_TARGET)}.`,
    (v) => controller.setTarget(v),
  );

  const seedField = useCommittedField(
    seed,
    (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_SEED ? null : `Enter a whole number from 0 to ${formatInt(MAX_SEED)}.`),
    (v) => controller.setSeed(v),
  );

  const onSubmit = (event: FormEvent) => event.preventDefault();


  return (
    <form className="controls" onSubmit={onSubmit} aria-label="Simulation settings">
      <fieldset className="control-group">
        <legend>Estimator</legend>
        <div className="estimator-options">
          {ESTIMATOR_ORDER.map((id: EstimatorId) => {
            const est = ESTIMATORS[id];
            return (
              <label key={id} className="estimator-option">
                <input
                  type="radio"
                  name="estimator"
                  value={id}
                  checked={estimatorId === id}
                  onChange={() => controller.setEstimator(id)}
                />
                <span className="estimator-name">{est.name}</span>
                <span className="estimator-formula">{est.formula}</span>
                {est.original && <span className="estimator-tag">Original</span>}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="control-group">
        <label className="control-label" htmlFor={ids.samples}>
          Samples
        </label>
        <div className="samples-row">
          <input
            id={ids.samples}
            className="field"
            inputMode="numeric"
            autoComplete="off"
            value={samples.text}
            aria-invalid={samples.error ? true : undefined}
            aria-describedby={samples.error ? ids.samplesError : undefined}
            onChange={(e) => samples.setText(e.target.value)}
            onBlur={samples.submit}
            onKeyDown={(e) => e.key === 'Enter' && samples.submit()}
          />
          <div className="presets" role="group" aria-label="Sample presets">
            {SAMPLE_PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                className="preset"
                aria-pressed={target === value}
                aria-label={formatInt(value)}
                onClick={() => controller.setTarget(value)}
              >
                {presetLabel(value)}
              </button>
            ))}
          </div>
        </div>
        {samples.error && (
          <p id={ids.samplesError} className="field-error">
            {samples.error}
          </p>
        )}
      </div>

      <div className="control-group">
        <div className="control-label-row">
          <label className="control-label" htmlFor={ids.speed}>
            Speed
          </label>
          <output htmlFor={ids.speed} className="control-value">
            {formatInt(SPEEDS[speedIndex])} {SPEEDS[speedIndex] === 1 ? 'point' : 'points'} per frame
          </output>
        </div>
        <input
          id={ids.speed}
          className="slider"
          type="range"
          min={0}
          max={SPEEDS.length - 1}
          step={1}
          value={speedIndex}
          aria-valuetext={`${formatInt(SPEEDS[speedIndex])} points per frame`}
          onChange={(e) => controller.setSpeed(Number(e.target.value))}
        />
      </div>

      <div className="control-group">
        <label className="control-label" htmlFor={ids.seed}>
          Seed
        </label>
        <div className="seed-row">
          <input
            id={ids.seed}
            className="field"
            inputMode="numeric"
            autoComplete="off"
            value={seedField.text}
            aria-invalid={seedField.error ? true : undefined}
            aria-describedby={seedField.error ? ids.seedError : undefined}
            onChange={(e) => seedField.setText(e.target.value)}
            onBlur={seedField.submit}
            onKeyDown={(e) => e.key === 'Enter' && seedField.submit()}
          />
          <button type="button" className="button button-quiet" onClick={() => controller.setSeed(randomSeed())}>
            New seed
          </button>
        </div>
        {seedField.error ? (
          <p id={ids.seedError} className="field-error">
            {seedField.error}
          </p>
        ) : (
          <p className="field-hint">The same seed and estimator always reproduce the same run.</p>
        )}
      </div>

    </form>
  );
}

/** Run/Pause, Reset and Export CSV. Rendered under the estimate readout. */
export function RunActions() {
  const controller = useController();
  const { status, n } = useSnapshot();
  const primaryLabel =
    status === 'running' ? 'Pause' : status === 'paused' ? 'Resume' : status === 'done' ? 'Run with a new seed' : 'Run';

  return (
    <div className="actions">
      <button type="button" className="button button-primary" onClick={() => controller.toggle()}>
        {primaryLabel}
      </button>
      <button type="button" className="button" onClick={() => controller.reset()} disabled={n === 0}>
        Reset
      </button>
      <button type="button" className="button" onClick={() => downloadCsv(controller.sim)} disabled={n === 0}>
        Export CSV
      </button>
    </div>
  );
}
