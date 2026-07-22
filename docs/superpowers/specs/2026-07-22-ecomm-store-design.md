# Ecommerce Store — Design

Date: 2026-07-22

## Goal

APIs for a cart + checkout flow with an nth-order discount system, plus two
admin APIs (generate a code when eligible; report store totals). In-memory
store. Backend required; a minimal cart→checkout frontend is included.

## Core business rule (the ambiguous part, pinned down)

- A single **global** order counter drives eligibility. No customer/account
  concept — the spec never mentions one.
- **Generation is gated; redemption is not.**
  - Admin `generate` succeeds only when `orderCount > 0 && orderCount % n == 0`
    **and** no unused code is currently outstanding. Otherwise it fails with a
    clear reason. (Strict: one active code at a time, minted only at the exact
    boundary.)
  - A generated code is a real coupon: valid at checkout as long as it
    **exists and is unused**. Redemption does not re-check the boundary, so a
    valid code can't silently stop working because someone else ordered.
- A code is **single-use**, applies **x% off the whole cart**, and is **not**
  customer-bound. Consumed on the successful checkout that uses it.
- Defaults: `n = 3`, `x = 10%`, both env-overridable.

## Architecture

Node.js + TypeScript, Express, in-memory. Layered so business logic is
testable without HTTP:

```
src/
  domain/
    store.ts     in-memory state + operations (cart, orders, codes, counters)
    discount.ts  nth-order eligibility + code generation/validation rules
  http/
    routes.ts    Express routes → thin adapters over domain
    server.ts    app wiring
  config.ts      n, x, defaults (env-overridable)
  index.ts       entry point
web/             static single-page cart→checkout UI
tests/           unit tests (Vitest) + a couple supertest HTTP tests
```

Principle: routes are thin, domain is pure. nth-order logic, validation, and
totals live in `domain/` with zero HTTP dependencies. The HTTP layer parses,
serializes, and maps domain errors to status codes.

## Data model (in-memory)

```ts
Cart:   { id, items: [{ productId, name, unitPrice, quantity }] }
Order:  { id, items, subtotal, discountCode|null, discountAmount, total, createdAt }
Code:   { code, percentOff, used, generatedAtOrderCount }

Store:
  carts: Map<id, Cart>
  orders: Order[]
  codes: Map<code, Code>
  orderCount: number      // global counter driving nth-order logic
```

- No product catalog — items carry their price at add-to-cart time (in-memory
  simplicity).
- Money as **integer cents** everywhere to avoid float rounding bugs.

## API surface

**Cart**
- `POST /api/cart/:cartId/items` — add `{ productId, name, unitPrice, quantity }`.
  Creates cart if absent. Returns cart.
- `GET /api/cart/:cartId` — view cart.

**Checkout**
- `POST /api/checkout` — `{ cartId, discountCode? }`. Validates code if present
  (exists + unused), computes totals, creates order, consumes the code, clears
  the cart. Returns the order. Invalid/used code → 400.

**Admin**
- `POST /api/admin/discount-codes` — generate. Succeeds only if
  `orderCount > 0 && orderCount % n == 0 && no unused code outstanding`; else
  409 with reason. Returns the new code.
- `GET /api/admin/stats` — `{ itemsPurchased, totalRevenue, discountCodes[],
  totalDiscountGiven }`.

Error contract: `{ error: { code, message } }`. Statuses: 400 validation,
404 missing cart, 409 gate violation.

## Testing & deliverables

- Vitest unit tests on `domain/`: nth-order gate (boundary / off-boundary /
  already-outstanding), single-use consumption, discount math in cents, stats
  aggregation, invalid-code rejection.
- A couple of supertest HTTP tests for the happy path.
- `README.md` (setup/run/test + curl), `DECISIONS.md` (≥5 decisions),
  `requests.http` collection.
- Commits showing progression: scaffold → domain → cart → checkout → admin →
  tests → frontend → docs.

## Deliberate simplifications (documented, not accidental)

- Global counter, no customer identity — matches spec, avoids inventing auth.
- Mint/redeem separation — generation gated, redemption only needs a valid
  unused code.
- In-memory, single-process — no persistence, no cross-instance concurrency
  handling. Node's single-threaded event loop makes the counter operations
  atomic enough for this exercise.

## Open questions

None outstanding — all core ambiguities resolved during brainstorming.
