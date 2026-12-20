import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { formatCount, superscript } from '../lib/format';

export type Point = readonly [x: number, y: number];

export interface Series {
  key: string;
  label: string;
  color: string;
  points: Point[];
  /** Line width in px. */
  width?: number;
  dash?: string;
  opacity?: number;
}

export interface Tick {
  value: number;
  label: string;
}

interface Props {
  title: string;
  description: string;
  xMax: number;
  yScale: 'linear' | 'log';
  yDomain: [number, number];
  yTicks: Tick[];
  /** Hoverable data series, all sampled at the same x values. */
  series: Series[];
  /** Reference curves drawn under the data, not hoverable. */
  guides?: Series[];
  /** Filled region drawn first, as [x, lower, upper] triples. */
  band?: { color: string; points: [number, number, number][] };
  reference?: { y: number; label: string; color: string };
  formatValue: (y: number) => string;
}

const HEIGHT = 248;
const MARGIN = { top: 14, right: 40, bottom: 34, left: 56 };

function decadeTicks(max: number): Tick[] {
  const ticks: Tick[] = [];
  for (let v = 1; v <= max * 1.0001; v *= 10) ticks.push({ value: v, label: formatCount(v) });
  return ticks;
}

export function logTicks(minExp: number, maxExp: number): Tick[] {
  const ticks: Tick[] = [];
  for (let e = minExp; e <= maxExp; e++) ticks.push({ value: 10 ** e, label: e === 0 ? '1' : `10${superscript(e)}` });
  return ticks;
}

/** Index of the point whose x is closest to `x` in log space. Points are sorted by x. */
function nearest(points: Point[], x: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid][0] < x) lo = mid;
    else hi = mid;
  }
  return Math.abs(Math.log(points[lo][0] / x)) <= Math.abs(Math.log(points[hi][0] / x)) ? lo : hi;
}

export function LogChart(props: Props) {
  const { title, description, xMax, yScale, yDomain, yTicks, series, guides = [], band, reference, formatValue } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hover, setHover] = useState<number | null>(null);
  const titleId = useId();
  const descId = useId();
  const clipId = useId();

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const innerW = width - MARGIN.left - MARGIN.right;
  const innerH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const logXMax = Math.log10(Math.max(10, xMax));

  const sx = (x: number) => MARGIN.left + (Math.log10(x) / logXMax) * innerW;
  const sy = useMemo(() => {
    const [lo, hi] = yDomain;
    if (yScale === 'log') {
      const a = Math.log10(lo);
      const b = Math.log10(hi);
      return (y: number) => MARGIN.top + (1 - (Math.log10(y) - a) / (b - a)) * innerH;
    }
    return (y: number) => MARGIN.top + (1 - (y - lo) / (hi - lo)) * innerH;
  }, [yDomain, yScale, innerH]);

  const valid = (y: number) => Number.isFinite(y) && (yScale === 'linear' || y > 0);

  const path = (points: Point[]) => {
    let d = '';
    let pen = false;
    for (const [x, y] of points) {
      if (!valid(y) || x > xMax) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${sx(x).toFixed(1)} ${sy(y).toFixed(1)}`;
      pen = true;
    }
    return d;
  };

  const bandPath = band
    ? (() => {
        const pts = band.points.filter(([x]) => x <= xMax);
        if (pts.length < 2) return '';
        const upper = pts.map(([x, , hi]) => `${sx(x).toFixed(1)} ${sy(hi).toFixed(1)}`);
        const lower = pts.map(([x, lo]) => `${sx(x).toFixed(1)} ${sy(lo).toFixed(1)}`).reverse();
        return `M${upper.join('L')}L${lower.join('L')}Z`;
      })()
    : '';

  // Direct labels at the right-hand end of each data series, nudged apart.
  const endLabels = series
    .map((s) => {
      const last = [...s.points].reverse().find(([, y]) => valid(y));
      if (!last) return null;
      const y = Math.min(MARGIN.top + innerH, Math.max(MARGIN.top, sy(last[1])));
      return { key: s.key, label: s.key, color: s.color, x: sx(last[0]), y };
    })
    .filter((l): l is NonNullable<typeof l> => l !== null)
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < endLabels.length; i++) {
    if (endLabels[i].y - endLabels[i - 1].y < 13) endLabels[i].y = endLabels[i - 1].y + 13;
  }

  const xs = series[0]?.points ?? [];
  const onPointerMove = (event: PointerEvent<SVGRectElement>) => {
    if (xs.length === 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = Math.min(Math.max(0, event.clientX - rect.left), innerW);
    const x = 10 ** ((px / innerW) * logXMax);
    setHover(nearest(xs, x));
  };

  const hoverIndex = hover !== null && hover < xs.length ? hover : null;
  const hoverX = hoverIndex !== null ? sx(xs[hoverIndex][0]) : 0;

  return (
    <div className="chart" ref={wrapRef}>
      <svg
        width={width}
        height={HEIGHT}
        viewBox={`0 0 ${width} ${HEIGHT}`}
        role="img"
        aria-labelledby={`${titleId} ${descId}`}
      >
        <title id={titleId}>{title}</title>
        <desc id={descId}>{description}</desc>
        <defs>
          <clipPath id={clipId}>
            <rect x={MARGIN.left} y={MARGIN.top} width={innerW} height={innerH} />
          </clipPath>
        </defs>

        <g className="chart-grid">
          {decadeTicks(xMax).map((t) => (
            <g key={`x${t.value}`}>
              <line x1={sx(t.value)} x2={sx(t.value)} y1={MARGIN.top} y2={MARGIN.top + innerH} />
              <text className="chart-tick" x={sx(t.value)} y={HEIGHT - 12} textAnchor="middle">
                {t.label}
              </text>
            </g>
          ))}
          {yTicks.map((t) => (
            <g key={`y${t.value}`}>
              <line x1={MARGIN.left} x2={MARGIN.left + innerW} y1={sy(t.value)} y2={sy(t.value)} />
              <text className="chart-tick" x={MARGIN.left - 8} y={sy(t.value) + 4} textAnchor="end">
                {t.label}
              </text>
            </g>
          ))}
        </g>

        <g clipPath={`url(#${clipId})`}>
          {bandPath && <path d={bandPath} fill={band!.color} opacity={0.1} />}
          {reference && (
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + innerW}
              y1={sy(reference.y)}
              y2={sy(reference.y)}
              stroke={reference.color}
              strokeWidth={1.25}
              strokeDasharray="5 4"
            />
          )}
          {guides.map((g) => (
            <path
              key={g.key}
              d={path(g.points)}
              fill="none"
              stroke={g.color}
              strokeWidth={g.width ?? 1}
              strokeDasharray={g.dash}
              opacity={g.opacity ?? 0.7}
            />
          ))}
          {series.map((s) => (
            <path
              key={s.key}
              d={path(s.points)}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={s.dash}
              opacity={s.opacity ?? 1}
            />
          ))}
        </g>

        {reference && (
          <text className="chart-label" x={MARGIN.left - 8} y={sy(reference.y) + 4} textAnchor="end">
            {reference.label}
          </text>
        )}
        {endLabels.map((l) => (
          <text key={l.key} className="chart-label" x={Math.min(l.x + 6, MARGIN.left + innerW + 6)} y={l.y + 4}>
            {l.label}
          </text>
        ))}

        <line
          className="chart-axis"
          x1={MARGIN.left}
          x2={MARGIN.left + innerW}
          y1={MARGIN.top + innerH}
          y2={MARGIN.top + innerH}
        />

        {hoverIndex !== null && (
          <g className="chart-hover" pointerEvents="none">
            <line x1={hoverX} x2={hoverX} y1={MARGIN.top} y2={MARGIN.top + innerH} />
            {series.map((s) => {
              const y = s.points[hoverIndex]?.[1];
              if (y === undefined || !valid(y) || y < yDomain[0] || y > yDomain[1]) return null;
              return <circle key={s.key} cx={hoverX} cy={sy(y)} r={4} fill={s.color} stroke="var(--paper)" strokeWidth={2} />;
            })}
          </g>
        )}

        <rect
          x={MARGIN.left}
          y={MARGIN.top}
          width={innerW}
          height={innerH}
          fill="transparent"
          onPointerMove={onPointerMove}
          onPointerDown={onPointerMove}
          onPointerLeave={() => setHover(null)}
        />
      </svg>

      {hoverIndex !== null && (
        <div
          className="chart-tooltip"
          style={{
            left: Math.min(hoverX + 12, width - 180),
            top: MARGIN.top + 4,
          }}
          aria-hidden="true"
        >
          <div className="chart-tooltip-n">n = {xs[hoverIndex][0].toLocaleString('en-US')}</div>
          {series.map((s) => (
            <div key={s.key} className="chart-tooltip-row">
              <i style={{ background: s.color }} />
              <span>{s.label}</span>
              <b>{formatValue(s.points[hoverIndex]?.[1] ?? NaN)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
