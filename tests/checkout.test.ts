import { describe, it, expect } from "vitest";
import { createStore } from "../src/domain/store.js";
import { checkout } from "../src/domain/checkout.js";
import { generateCode } from "../src/domain/discount.js";
import { applyPercent } from "../src/domain/money.js";
import { AppError } from "../src/domain/errors.js";

function seedCart(store = createStore(), cartId = "c1") {
  store.addItem(cartId, { productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
  store.addItem(cartId, { productId: "p2", name: "Pen", unitPrice: 150, quantity: 1 });
  return store; // subtotal = 500*2 + 150 = 1150
}

describe("checkout without a code", () => {
  it("creates an order, increments the counter, and clears the cart", () => {
    const store = seedCart();
    const order = checkout(store, { cartId: "c1" });
    expect(order.subtotal).toBe(1150);
    expect(order.discountAmount).toBe(0);
    expect(order.total).toBe(1150);
    expect(order.discountCode).toBeNull();
    expect(store.orderCount).toBe(1);
    expect(store.carts.has("c1")).toBe(false);
    expect(store.orders).toHaveLength(1);
  });
});

describe("checkout errors", () => {
  it("rejects a missing cart", () => {
    const store = createStore();
    expect(() => checkout(store, { cartId: "ghost" })).toThrowError(AppError);
  });

  it("rejects an empty cart", () => {
    const store = createStore();
    store.addItem("c1", { productId: "p1", name: "Mug", unitPrice: 500, quantity: 1 });
    store.getCart("c1").items = [];
    expect(() => checkout(store, { cartId: "c1" })).toThrowError(/empty/i);
  });
});

describe("checkout with a valid code", () => {
  it("applies the discount and marks the code used", () => {
    const store = seedCart();
    store.orderCount = 3;
    const code = generateCode(store, { nthOrder: 3, percent: 10 });

    const order = checkout(store, { cartId: "c1", discountCode: code.code });
    expect(order.discountAmount).toBe(applyPercent(1150, 10)); // 115
    expect(order.total).toBe(1150 - 115);
    expect(order.discountCode).toBe(code.code);
    expect(store.codes.get(code.code)?.used).toBe(true);
  });

  it("rejects reusing a consumed code", () => {
    const store = seedCart();
    store.orderCount = 3;
    const code = generateCode(store, { nthOrder: 3, percent: 10 });
    checkout(store, { cartId: "c1", discountCode: code.code });

    seedCart(store, "c2");
    expect(() => checkout(store, { cartId: "c2", discountCode: code.code })).toThrowError(/used/i);
  });
});
