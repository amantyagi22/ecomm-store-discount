import type { Code, Store } from "./store.js";

export interface Stats {
  itemsPurchased: number; // total units across all orders
  totalRevenue: number; // cents actually collected (post-discount)
  totalDiscountGiven: number; // cents discounted across all orders
  discountCodes: Code[]; // every code, used or not
}

// Aggregates store-wide totals for the admin report. Revenue is deliberately
// post-discount — the money the store actually took in.
export function stats(store: Store): Stats {
  let itemsPurchased = 0;
  let totalRevenue = 0;
  let totalDiscountGiven = 0;

  for (const order of store.orders) {
    for (const item of order.items) itemsPurchased += item.quantity;
    totalRevenue += order.total;
    totalDiscountGiven += order.discountAmount;
  }

  return {
    itemsPurchased,
    totalRevenue,
    totalDiscountGiven,
    discountCodes: [...store.codes.values()],
  };
}
