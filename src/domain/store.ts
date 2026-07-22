import { AppError } from "./errors.js";

export interface CartItem {
  productId: string;
  name: string;
  unitPrice: number; // cents
  quantity: number;
}

export interface Cart {
  id: string;
  items: CartItem[];
}

export interface Order {
  id: string;
  items: CartItem[];
  subtotal: number; // cents, before discount
  discountCode: string | null;
  discountAmount: number; // cents
  total: number; // cents, after discount
  createdAt: string; // ISO timestamp
}

export interface Code {
  code: string;
  percentOff: number;
  used: boolean;
  generatedAtOrderCount: number; // order count at the moment it was minted
}

// In-memory store. Single process, single instance — Node's event loop makes
// each synchronous method effectively atomic, which is all this exercise needs.
// See DECISIONS.md for the concurrency/persistence trade-off.
export class Store {
  readonly carts = new Map<string, Cart>();
  readonly orders: Order[] = [];
  readonly codes = new Map<string, Code>();
  orderCount = 0;

  // Adds an item to a cart, creating the cart if it does not exist yet.
  // Re-adding the same productId increases its quantity rather than duplicating.
  addItem(cartId: string, item: CartItem): Cart {
    let cart = this.carts.get(cartId);
    if (!cart) {
      cart = { id: cartId, items: [] };
      this.carts.set(cartId, cart);
    }

    const existing = cart.items.find((i) => i.productId === item.productId);
    if (existing) {
      existing.quantity += item.quantity;
    } else {
      cart.items.push({ ...item });
    }
    return cart;
  }

  getCart(cartId: string): Cart {
    const cart = this.carts.get(cartId);
    if (!cart) {
      throw new AppError("cart_not_found", 404, `Cart '${cartId}' not found`);
    }
    return cart;
  }

  // True when there is a minted code that has not been redeemed. Used to keep
  // at most one active code outstanding at a time.
  hasUnusedCode(): boolean {
    for (const code of this.codes.values()) {
      if (!code.used) return true;
    }
    return false;
  }
}

export function createStore(): Store {
  return new Store();
}
