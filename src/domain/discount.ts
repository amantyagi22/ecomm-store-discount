import { randomUUID } from "node:crypto";
import { AppError } from "./errors.js";
import type { Code, Store } from "./store.js";

export interface DiscountOptions {
  nthOrder: number; // mint eligibility cadence
  percent: number; // percent off applied by the minted code
}

// Mints a discount code — but only when the store is exactly at an nth-order
// boundary and no unused code is already outstanding. Minting is the gated
// event; redemption (validateCode) is not. See DECISIONS.md.
export function generateCode(store: Store, { nthOrder, percent }: DiscountOptions): Code {
  if (store.orderCount === 0 || store.orderCount % nthOrder !== 0) {
    throw new AppError(
      "not_eligible",
      409,
      `Not eligible: a code can only be generated on every ${nthOrder}th order ` +
        `(current order count: ${store.orderCount})`,
    );
  }
  if (store.hasUnusedCode()) {
    throw new AppError(
      "code_outstanding",
      409,
      "An unused discount code is already outstanding; redeem it before generating another",
    );
  }

  const code: Code = {
    code: `SAVE${percent}-${randomUUID().slice(0, 8).toUpperCase()}`,
    percentOff: percent,
    used: false,
    generatedAtOrderCount: store.orderCount,
  };
  store.codes.set(code.code, code);
  return code;
}

// Returns the code if it exists and has not been redeemed. Does NOT re-check
// the nth-order boundary: once minted, a code stays valid until used.
export function validateCode(store: Store, code: string): Code {
  const found = store.codes.get(code);
  if (!found) {
    throw new AppError("invalid_code", 400, `Discount code '${code}' is not valid`);
  }
  if (found.used) {
    throw new AppError("code_used", 400, `Discount code '${code}' has already been used`);
  }
  return found;
}
