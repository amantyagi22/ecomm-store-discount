# ecomm-store

Cart, checkout, and an nth-order discount system, plus two admin APIs — built
as a small TypeScript/Express service with an in-memory store.

## What it does

- Add items to a cart and check out to place an order.
- Every **nth** order makes the store eligible to generate one discount code.
- A discount code gives **x%** off the whole cart, is **single-use**, and is
  validated at checkout.
- Admin can generate a code (only when eligible) and view store totals.

`n` and `x` default to **3** and **10%** and are env-overridable.

## Setup

```bash
npm install
```

## Run

```bash
npm run dev      # dev server with reload (tsx) on http://localhost:3000
# or
npm run build && npm start
```

Open <http://localhost:3000> for a minimal cart → checkout UI.

## Test

```bash
npm test         # runs the Vitest suite (domain unit tests + HTTP tests)
```

## Config

| Env var              | Default | Meaning                                   |
| -------------------- | ------- | ----------------------------------------- |
| `DISCOUNT_NTH_ORDER` | `3`     | Generate a code on every nth order        |
| `DISCOUNT_PERCENT`   | `10`    | Percent off applied by a code             |
| `PORT`               | `3000`  | HTTP port                                 |

Example: `DISCOUNT_NTH_ORDER=5 DISCOUNT_PERCENT=15 npm run dev`

## API

All money is in **integer cents** (e.g. `500` = $5.00).

| Method | Path                         | Purpose                                |
| ------ | ---------------------------- | -------------------------------------- |
| POST   | `/api/cart/:cartId/items`    | Add an item (creates cart if absent)   |
| GET    | `/api/cart/:cartId`          | View a cart                            |
| POST   | `/api/checkout`              | Check out; applies a code if provided  |
| POST   | `/api/admin/discount-codes`  | Generate a code (only when eligible)   |
| GET    | `/api/admin/stats`           | Store totals                           |

### Errors

Failures return the appropriate status and a consistent envelope:

```json
{ "error": { "code": "cart_not_found", "message": "Cart 'x' not found" } }
```

- `400` — invalid body, or invalid/used discount code
- `404` — cart not found
- `409` — not eligible to generate a code (off boundary, no orders, or one
  already outstanding)

## Example flow (curl)

```bash
# Add an item and check out three times (n = 3) to become eligible.
for i in 1 2 3; do
  curl -s -X POST localhost:3000/api/cart/c$i/items \
    -H 'Content-Type: application/json' \
    -d '{"productId":"p1","name":"Mug","unitPrice":500,"quantity":2}' > /dev/null
  curl -s -X POST localhost:3000/api/checkout \
    -H 'Content-Type: application/json' -d "{\"cartId\":\"c$i\"}" > /dev/null
done

# Now eligible — generate a code.
CODE=$(curl -s -X POST localhost:3000/api/admin/discount-codes | \
  sed -E 's/.*"code":"([^"]+)".*/\1/')
echo "code: $CODE"

# Use it on a new cart.
curl -s -X POST localhost:3000/api/cart/c4/items \
  -H 'Content-Type: application/json' \
  -d '{"productId":"p1","name":"Mug","unitPrice":500,"quantity":2}' > /dev/null
curl -s -X POST localhost:3000/api/checkout \
  -H 'Content-Type: application/json' \
  -d "{\"cartId\":\"c4\",\"discountCode\":\"$CODE\"}"

# Store totals.
curl -s localhost:3000/api/admin/stats
```

See `requests.http` for a ready-to-run request collection (VS Code REST Client
/ JetBrains HTTP client).

## How the discount rule works

- The store keeps a single **global order counter**.
- `POST /api/admin/discount-codes` mints a code **only** when
  `orderCount > 0 && orderCount % n == 0` **and** no unused code is already
  outstanding. Otherwise it returns `409` with the reason.
- Minting is the gated event. **Redemption is not**: once a code exists and is
  unused it stays valid at checkout, so a code can't silently stop working just
  because another order came in. It's consumed on the checkout that uses it.

Design rationale lives in [DECISIONS.md](./DECISIONS.md).

## Project layout

```
src/
  domain/      pure business logic — no HTTP (the unit-tested core)
    money.ts     cent-based percentage math
    errors.ts    AppError (code + status)
    store.ts     in-memory state + cart ops + shared types
    discount.ts  nth-order gate + code validation
    checkout.ts  cart → order, discount application
    stats.ts     admin totals aggregation
  http/
    routes.ts    thin Express adapters + input validation + error middleware
    server.ts    app wiring, static frontend
  config.ts    n, x, port (env-overridable)
  index.ts     entry point
web/           minimal single-page frontend
tests/         Vitest unit + HTTP tests
```
