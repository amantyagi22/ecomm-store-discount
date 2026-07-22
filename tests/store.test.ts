import { describe, it, expect } from "vitest";
import { applyPercent } from "../src/domain/money.js";
import { createStore } from "../src/domain/store.js";
import { AppError } from "../src/domain/errors.js";

describe("applyPercent", () => {
  it("takes a clean percentage of a cent amount", () => {
    expect(applyPercent(1000, 10)).toBe(100);
  });

  it("rounds to the nearest cent", () => {
    // 10% of 999 = 99.9 → 100
    expect(applyPercent(999, 10)).toBe(100);
  });
});

describe("store carts", () => {
  it("creates a cart on first add and appends the item", () => {
    const store = createStore();
    const cart = store.addItem("c1", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
    expect(cart.id).toBe("c1");
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(2);
  });

  it("merges quantity when the same product is added again", () => {
    const store = createStore();
    store.addItem("c1", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
    const cart = store.addItem("c1", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 3 });
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(5);
  });

  it("throws a 404 AppError when getting a missing cart", () => {
    const store = createStore();
    try {
      store.getCart("nope");
      expect.unreachable("should have thrown");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).status).toBe(404);
    }
  });
});
