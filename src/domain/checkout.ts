import { randomUUID } from "node:crypto";
import { AppError } from "./errors.js";
import { applyPercent } from "./money.js";
import { validateCode } from "./discount.js";
import type { Order, Store } from "./store.js";

export interface CheckoutInput {
  cartId: string;
  discountCode?: string;
}

// Turns a cart into an order: validates an optional discount code, computes
// totals in cents, records the order, bumps the global order counter, consumes
// the code, and clears the cart.
export function checkout(store: Store, { cartId, discountCode }: CheckoutInput): Order {
  const cart = store.getCart(cartId); // throws 404 if missing
  if (cart.items.length === 0) {
    throw new AppError("empty_cart", 400, "Cannot check out an empty cart");
  }

  const subtotal = cart.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  let discountAmount = 0;
  let appliedCode: string | null = null;
  if (discountCode) {
    const code = validateCode(store, discountCode); // throws 400 if invalid/used
    discountAmount = applyPercent(subtotal, code.percentOff);
    code.used = true;
    appliedCode = code.code;
  }

  const order: Order = {
    id: randomUUID(),
    items: cart.items.map((i) => ({ ...i })),
    subtotal,
    discountCode: appliedCode,
    discountAmount,
    total: subtotal - discountAmount,
    createdAt: new Date().toISOString(),
  };

  store.orders.push(order);
  store.orderCount += 1;
  store.carts.delete(cartId);

  return order;
}
