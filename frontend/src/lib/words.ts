import type { Karat, Result } from './gold.ts';

export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
export const percent = (share: number) => Math.round(share * 100) + '%';
export const grams = (g: number) => g.toFixed(2) + '\u00a0g';

export const headline = (r: Result, karat: Karat) =>
  ({ match: `Fits ${karat}K`, mismatch: `Not solid ${karat}K`, unsure: 'Can’t tell' })[r.verdict];

/** "88% to 95%", or a limit when one end is zero. */
export const range = (low: number, high: number) =>
  high === 0
    ? 'No gold'
    : low === 0
      ? `${percent(high)} at most`
      : `${percent(low)} to ${percent(high)}`;
