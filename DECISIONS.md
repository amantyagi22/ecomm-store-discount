# Design Decisions

Six decisions, most-interesting first.

## Decision: Global order counter, no customer identity

**Context:** "Every nth order gets a coupon code" — but nth order *of what*?
Per customer, or across the whole store?

**Options Considered:**
- Option A: Single global counter across all orders.
- Option B: Per-customer counter (each customer earns a code on their own nth
  order).

**Choice:** Global counter (A).

**Why:** The spec never mentions customers, accounts, or authentication
anywhere — and the two admin APIs are store-wide ("generate a code if the
condition is satisfied", "list totals across the store"). Per-customer would
require inventing an identity/auth system the brief didn't ask for, which is
scope I'd have to justify rather than requirements I was given. Global matches
the literal wording and keeps the whole thing honest to the exercise. If this
were a real loyalty program, per-customer is the likely eventual shape, and the
counter would move onto a customer record — but that's a YAGNI call today.

## Decision: Minting is gated; redemption is not

**Context:** The spec separates "generate a code (admin, if eligible)" from
"apply a code (checkout, validate first)". Does *applying* a code also require
the store to still be at an nth boundary, or only that the code exists and is
unused?

**Options Considered:**
- Option A: Redemption only needs a valid, unused code.
- Option B: Redemption re-checks the nth-order boundary at checkout time.

**Choice:** Gate at mint, not at redemption (A).

**Why:** Option B produces a genuinely broken UX: a customer holding a valid
code could have it stop working because *someone else's* order moved the global
counter off the boundary. That's not how coupons behave. Making minting the
single gated event — with at most one unused code outstanding at a time — keeps
the admin API meaningful (it's the thing that decides eligibility) while a
minted code behaves like a real coupon until consumed. This is the most
important design tension in the exercise, hence it's second only to the counter
decision.

## Decision: Money as integer cents

**Context:** Prices, subtotals, and percentage discounts need arithmetic.

**Options Considered:**
- Option A: Integer cents everywhere.
- Option B: Floating-point dollars.

**Choice:** Integer cents (A), with `applyPercent` rounding to the nearest cent.

**Why:** Floats can't represent most decimal money values exactly, so
`0.1 + 0.2 !== 0.3` bites you the moment you sum a cart or take a percentage.
Integer cents sidesteps it entirely; the only rounding decision is the discount,
which rounds half-up to the nearest cent (`Math.round`). A production system
would likely reach for a decimal library at the DB boundary, but cents is
correct and dependency-free for in-memory work.

## Decision: In-memory, single-process store

**Context:** The brief explicitly allows in-memory storage.

**Options Considered:**
- Option A: Plain in-memory `Map`/array state in a single process.
- Option B: A database (or Redis) even though not required.

**Choice:** In-memory (A).

**Why:** A database adds setup, schema, and connection concerns that add zero
signal for what's being evaluated (API design + the discount logic). Node's
single-threaded event loop makes each synchronous store method effectively
atomic, so the "one unused code at a time" and counter invariants hold without
locks. The known ceilings — no persistence across restarts, no horizontal
scaling — are the explicit trade-off. The upgrade path is clean: the domain
layer never touches HTTP or storage internals, so swapping `Store` for a
repository backed by a real DB is a localized change.

## Decision: Pure domain layer, thin HTTP layer

**Context:** Where should business logic live relative to Express?

**Options Considered:**
- Option A: Business logic in `domain/` with zero HTTP dependencies; routes are
  thin adapters.
- Option B: Logic inline in route handlers.

**Choice:** Layered (A).

**Why:** The graded "core business logic" (nth-order gate, discount math,
totals) is unit-tested by calling plain functions directly — no HTTP server, no
supertest, fast and precise. Routes just parse input, call one domain function,
and serialize the result. It also keeps each file small and single-purpose,
which is easier to read and to change. The cost is a little more indirection
than stuffing everything in handlers, which is worth it the moment there's more
than one caller or one test.

## Decision: Consistent error contract via `AppError`

**Context:** Validation failures, missing carts, and ineligible generation all
need clear, machine-readable responses.

**Options Considered:**
- Option A: Domain throws a typed `AppError { code, status, message }`; one
  Express middleware maps it to `{ error: { code, message } }` + status.
- Option B: Each route builds its own `res.status(...).json(...)`.

**Choice:** Typed error + central middleware (A).

**Why:** One place decides how errors become responses, so every endpoint
returns the same envelope and there's no per-route drift. The domain stays
mostly HTTP-agnostic (it carries a numeric status hint but never touches `res`).
Clients get a stable `code` to branch on rather than parsing prose. Unhandled
errors fall through to a 500 with the same shape, so nothing leaks a stack
trace.
