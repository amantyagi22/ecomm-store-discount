import { describe, it, expect } from "vitest";
import { createStore } from "../src/domain/store.js";
import { checkout } from "../src/domain/checkout.js";
import { generateCode } from "../src/domain/discount.js";
import { stats } from "../src/domain/stats.js";

describe("stats", () => {
  it("aggregates items, post-discount revenue, discounts, and codes", () => {
    const store = createStore();

    // Order 1: no discount. subtotal = 500*2 = 1000.
    store.addItem("c1", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
    checkout(store, { cartId: "c1" });

    // Two more plain orders to reach the nth boundary (orderCount = 3).
    store.addItem("c2", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 1 });
    checkout(store, { cartId: "c2" });
    store.addItem("c3", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 1 });
    checkout(store, { cartId: "c3" });

    // Order 4: discounted. subtotal = 1000, 10% off → discount 100, total 900.
    const code = generateCode(store, { nthOrder: 3, percent: 10 });
    store.addItem("c4", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
    checkout(store, { cartId: "c4", discountCode: code.code });

    const s = stats(store);
    expect(s.itemsPurchased).toBe(2 + 1 + 1 + 2); // 6
    // Revenue is money actually collected (post-discount): 1000+500+500+900.
    expect(s.totalRevenue).toBe(1000 + 500 + 500 + 900);
    expect(s.totalDiscountGiven).toBe(100);
    expect(s.discountCodes).toHaveLength(1);
    expect(s.discountCodes[0].used).toBe(true);
  });
});
