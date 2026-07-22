// Store configuration. All values env-overridable so tests and demos can tune
// the discount cadence without touching code.

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  // Every nth completed order makes the store eligible to mint one discount code.
  nthOrder: intFromEnv("DISCOUNT_NTH_ORDER", 3),
  // Percentage off the whole cart when a code is applied.
  discountPercent: intFromEnv("DISCOUNT_PERCENT", 10),
  port: intFromEnv("PORT", 3000),
};
