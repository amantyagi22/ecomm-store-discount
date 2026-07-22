// All money is integer cents to avoid floating-point rounding drift.

// Returns `percent`% of `cents`, rounded to the nearest whole cent.
export function applyPercent(cents: number, percent: number): number {
  return Math.round((cents * percent) / 100);
}
