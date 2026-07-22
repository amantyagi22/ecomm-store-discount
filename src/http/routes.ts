import { Router, type Request, type Response, type NextFunction } from "express";
import { config } from "../config.js";
import { AppError } from "../domain/errors.js";
import { createStore, type CartItem } from "../domain/store.js";
import { checkout } from "../domain/checkout.js";
import { generateCode } from "../domain/discount.js";
import { stats } from "../domain/stats.js";

// Small wrapper so route handlers can throw AppError synchronously and let the
// error middleware format the response.
function handle(fn: (req: Request, res: Response) => void) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      fn(req, res);
    } catch (err) {
      next(err);
    }
  };
}

// Validates and normalizes an add-to-cart body. Rejects anything that isn't a
// well-formed item with positive price and quantity — this is a trust boundary.
function parseItem(body: unknown): CartItem {
  const b = body as Record<string, unknown>;
  const productId = b?.productId;
  const name = b?.name;
  const unitPrice = b?.unitPrice;
  const quantity = b?.quantity;

  if (
    typeof productId !== "string" ||
    productId.length === 0 ||
    typeof name !== "string" ||
    name.length === 0 ||
    typeof unitPrice !== "number" ||
    !Number.isInteger(unitPrice) ||
    unitPrice < 0 ||
    typeof quantity !== "number" ||
    !Number.isInteger(quantity) ||
    quantity <= 0
  ) {
    throw new AppError(
      "invalid_body",
      400,
      "Item requires productId, name, integer unitPrice (cents) >= 0, and integer quantity > 0",
    );
  }
  return { productId, name, unitPrice, quantity };
}

// Builds the API router over a single shared in-memory store.
export function createRouter() {
  const store = createStore();
  const router = Router();

  router.post(
    "/cart/:cartId/items",
    handle((req, res) => {
      const item = parseItem(req.body);
      res.json(store.addItem(req.params.cartId, item));
    }),
  );

  router.get(
    "/cart/:cartId",
    handle((req, res) => {
      res.json(store.getCart(req.params.cartId));
    }),
  );

  router.post(
    "/checkout",
    handle((req, res) => {
      const cartId = req.body?.cartId;
      const discountCode = req.body?.discountCode;
      if (typeof cartId !== "string" || cartId.length === 0) {
        throw new AppError("invalid_body", 400, "checkout requires a cartId");
      }
      if (discountCode !== undefined && typeof discountCode !== "string") {
        throw new AppError("invalid_body", 400, "discountCode must be a string");
      }
      res.json(checkout(store, { cartId, discountCode }));
    }),
  );

  router.post(
    "/admin/discount-codes",
    handle((_req, res) => {
      const code = generateCode(store, {
        nthOrder: config.nthOrder,
        percent: config.discountPercent,
      });
      res.json(code);
    }),
  );

  router.get(
    "/admin/stats",
    handle((_req, res) => {
      res.json(stats(store));
    }),
  );

  return router;
}

// Express error middleware: maps AppError to its status + envelope, everything
// else to a 500. Must be registered last.
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }
  console.error(err);
  res.status(500).json({ error: { code: "internal_error", message: "Something went wrong" } });
}
