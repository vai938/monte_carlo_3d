/**
 * Colours that carry meaning in the 3D view and the charts. Mirrors the CSS
 * custom properties in styles.css; keep the two in step.
 */
export const palette = {
  paper: '#f4f6f2',
  ink: '#1b2420',
  graphite: '#59635e',
  rule: '#d6ded7',
  /** Samples inside the target body, and the 3D estimator's series. */
  hit: '#0a7a55',
  /** Samples outside the target body. */
  miss: '#a6aca8',
  /** The 2D dartboard series. */
  dartboard: '#4a5fa8',
  /** The true value of π. */
  reference: '#c8402f',
} as const;
