const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatInt(value: number): string {
  return integer.format(value);
}

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
};

export function superscript(value: number | string): string {
  return String(value).replace(/[-0-9]/g, (c) => SUPERSCRIPT[c]);
}

/** Small positive quantities: fixed notation down to 0.001, then a × 10ⁿ. */
export function formatSmall(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '–';
  if (value === 0) return '0';
  if (value >= 0.001) return value.toPrecision(digits);
  const exponent = Math.floor(Math.log10(value));
  const mantissa = value / 10 ** exponent;
  return `${mantissa.toFixed(digits - 1)} × 10${superscript(exponent)}`;
}

/** Compact sample counts for axis ticks: 1, 10, 100, 1k, 10k, 100k, 1M. */
export function formatCount(value: number): string {
  if (value >= 1_000_000) return `${value / 1_000_000}M`;
  if (value >= 1_000) return `${value / 1_000}k`;
  return String(value);
}

export const PI_DIGITS = '3.14159265358979';

/** Length of the common prefix between a formatted estimate and the digits of π. */
export function matchingPrefix(formatted: string): number {
  let i = 0;
  while (i < formatted.length && formatted[i] === PI_DIGITS[i]) i++;
  return i;
}
