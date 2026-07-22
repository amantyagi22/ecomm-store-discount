# Ecommerce Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cart + checkout APIs with an nth-order discount system and two admin APIs, in-memory, TypeScript/Express, with unit tests and a minimal frontend.

**Architecture:** Pure domain layer (`store.ts`, `discount.ts`) with zero HTTP deps holds all business logic; thin Express routes adapt HTTP to domain calls. Money in integer cents. Single global order counter drives eligibility.

**Tech Stack:** Node.js, TypeScript, Express, Vitest + supertest, tsx for dev.

## Global Constraints

- Money is **integer cents** everywhere. Never floats.
- `n` (order interval) and `x` (percent off) come from `config.ts`, env-overridable (`DISCOUNT_NTH_ORDER`, `DISCOUNT_PERCENT`). Defaults: `n=3`, `x=10`.
- Domain layer imports nothing from `http/` or Express. Routes are thin.
- Each task ends in one commit. Commit messages: short, lowercase, human, no co-author trailer.
- Error contract: domain throws `AppError { code, status, message }`; HTTP layer maps to `{ error: { code, message } }` + status.

---

### Task 1: Scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `vitest.config.ts`, `src/config.ts`, `src/index.ts`, `src/http/server.ts`

**Interfaces:**
- Produces: `createServer(): express.Express` from `src/http/server.ts`; `config { nthOrder, discountPercent, port }` from `src/config.ts`.

- [ ] Init `package.json` with deps: `express`; devDeps: `typescript`, `tsx`, `vitest`, `supertest`, `@types/express`, `@types/supertest`, `@types/node`. Scripts: `dev` (tsx watch), `build` (tsc), `start`, `test` (vitest run), `test:watch`.
- [ ] `tsconfig.json`: target ES2020, module NodeNext, strict, outDir dist, rootDir src.
- [ ] `.gitignore`: `node_modules`, `dist`.
- [ ] `src/config.ts`: read env with defaults `nthOrder=3`, `discountPercent=10`, `port=3000`.
- [ ] `src/http/server.ts`: `createServer()` returns express app with `express.json()` and a `GET /health` → `{ ok: true }`.
- [ ] `src/index.ts`: `createServer().listen(config.port)`.
- [ ] Run `npm install`, then `npm run build` — expect clean compile.
- [ ] Commit: `initial project setup`

---

### Task 2: Store + money helpers (domain)

**Files:**
- Create: `src/domain/money.ts`, `src/domain/errors.ts`, `src/domain/store.ts`, `tests/store.test.ts`

**Interfaces:**
- Produces:
  - `money.ts`: `applyPercent(cents: number, percent: number): number` (rounds to nearest cent).
  - `errors.ts`: `class AppError extends Error { code: string; status: number }`.
  - `store.ts`: `Store` class holding `carts`, `orders`, `codes`, `orderCount`. Methods: `addItem(cartId, item)`, `getCart(cartId)`, `createStore()` factory. Types `CartItem { productId, name, unitPrice, quantity }`, `Cart { id, items }`.

- [ ] **Test first** (`tests/store.test.ts`): `applyPercent(1000, 10) === 100`; `applyPercent(999, 10) === 100` (rounding). `addItem` creates cart when absent and appends; `addItem` merges quantity when same productId added twice; `getCart` on missing id throws `AppError` with `status 404`.
- [ ] Run `npx vitest run tests/store.test.ts` — expect FAIL (modules missing).
- [ ] Implement `money.ts`, `errors.ts`, `store.ts` minimally to pass.
- [ ] Run tests — expect PASS.
- [ ] Commit: `add in-memory store and money helpers`

---

### Task 3: Discount logic (domain)

**Files:**
- Create: `src/domain/discount.ts`, `tests/discount.test.ts`
- Modify: `src/domain/store.ts` (add `codes` ops if not already)

**Interfaces:**
- Consumes: `Store`, `AppError`.
- Produces in `discount.ts`:
  - `generateCode(store, { nthOrder, percent }): Code` — throws `AppError` (409) if `orderCount === 0`, `orderCount % nthOrder !== 0`, or an unused code already exists. Else creates + stores `Code { code, percentOff, used:false, generatedAtOrderCount }` and returns it.
  - `validateCode(store, code): Code` — throws `AppError` (400) if missing or used; else returns the code.
  - Code string format: `SAVE<percent>-<short random>`.
  - Type `Code { code, percentOff, used, generatedAtOrderCount }`.

- [ ] **Test first** (`tests/discount.test.ts`):
  - `generateCode` at `orderCount=0` throws 409.
  - `orderCount=3, n=3` → returns code with `percentOff=10`, stored, `used=false`.
  - Second `generateCode` while an unused code exists → throws 409.
  - `orderCount=4, n=3` → throws 409 (off boundary).
  - `validateCode` unknown → 400; used code → 400; valid unused → returns it.
- [ ] Run vitest — expect FAIL.
- [ ] Implement `discount.ts`. Use a counter or `crypto.randomUUID().slice(...)` for the random suffix (no `Math.random` needed; deterministic-enough for uniqueness).
- [ ] Run tests — expect PASS.
- [ ] Commit: `add nth-order discount generation and validation`

---

### Task 4: Checkout (domain)

**Files:**
- Create: `src/domain/checkout.ts`, `tests/checkout.test.ts`

**Interfaces:**
- Consumes: `Store`, `validateCode`, `applyPercent`, `AppError`.
- Produces: `checkout(store, { cartId, discountCode? }, { discountPercentIgnored? }): Order`.
  - Loads cart (404 if missing), rejects empty cart (400).
  - `subtotal = sum(unitPrice*quantity)`.
  - If `discountCode`: `validateCode` → `discountAmount = applyPercent(subtotal, code.percentOff)`, mark `code.used = true`.
  - `total = subtotal - discountAmount`.
  - Push `Order { id, items, subtotal, discountCode|null, discountAmount, total, createdAt }`, increment `orderCount`, delete cart.
  - Type `Order` as above.

- [ ] **Test first** (`tests/checkout.test.ts`):
  - checkout with no code: order total == subtotal, `orderCount` incremented, cart cleared.
  - checkout empty/missing cart → AppError.
  - checkout with valid code: `discountAmount == applyPercent(subtotal, 10)`, total reduced, code now `used`.
  - checkout reusing a used code → 400.
- [ ] Run vitest — expect FAIL.
- [ ] Implement `checkout.ts`.
- [ ] Run tests — expect PASS.
- [ ] Commit: `add checkout with discount application`

---

### Task 5: Stats (domain)

**Files:**
- Create: `src/domain/stats.ts`, `tests/stats.test.ts`

**Interfaces:**
- Produces: `stats(store): { itemsPurchased, totalRevenue, discountCodes: Code[], totalDiscountGiven }`.
  - `itemsPurchased` = sum of quantities across all orders.
  - `totalRevenue` = sum of order totals (post-discount — the money actually collected).
  - `totalDiscountGiven` = sum of `discountAmount`.
  - `discountCodes` = all codes (used + unused).

- [ ] **Test first** (`tests/stats.test.ts`): build a store with 2 orders (one discounted), assert each field. Include the revenue-is-post-discount assertion explicitly.
- [ ] Run vitest — expect FAIL.
- [ ] Implement `stats.ts`.
- [ ] Run tests — expect PASS.
- [ ] Commit: `add admin stats aggregation`

---

### Task 6: HTTP routes

**Files:**
- Create: `src/http/routes.ts`
- Modify: `src/http/server.ts` (mount routes + error middleware)

**Interfaces:**
- Consumes: all domain fns, a single shared `Store` instance.
- Routes: `POST /api/cart/:cartId/items`, `GET /api/cart/:cartId`, `POST /api/checkout`, `POST /api/admin/discount-codes`, `GET /api/admin/stats`.
- Error middleware: `AppError` → its status + `{ error: { code, message } }`; unknown → 500.
- Input validation: reject missing/invalid body fields with 400 before hitting domain.

- [ ] **Test first** (`tests/http.test.ts`, supertest): full happy path — add item → checkout (no code) → repeat to 3 orders → admin generate (200) → add item to new cart → checkout with code (discount applied) → stats reflects it. Plus one error case: checkout unknown cart → 404 with error shape.
- [ ] Run vitest — expect FAIL.
- [ ] Implement `routes.ts`, wire into `server.ts` with error middleware.
- [ ] Run tests — expect PASS. Run full `npm test`.
- [ ] Commit: `wire up http routes and error handling`

---

### Task 7: Minimal frontend

**Files:**
- Create: `web/index.html` (single file, vanilla JS, fetch calls)
- Modify: `src/http/server.ts` (serve `web/` static)

**Interfaces:** Uses the live API. Add-to-cart form, view cart, checkout with optional code field, shows the resulting order JSON.

- [ ] Implement `web/index.html` — no framework, just fetch + minimal styling.
- [ ] Serve static from `server.ts` (`express.static`).
- [ ] Manual check: `npm run dev`, open browser, add item + checkout works.
- [ ] Commit: `add minimal cart/checkout frontend`

---

### Task 8: Docs

**Files:**
- Create: `README.md`, `DECISIONS.md`, `requests.http`

**Interfaces:** none (docs).

- [ ] `README.md`: what it is, setup (`npm install`), run (`npm run dev`), test (`npm test`), env vars, API reference table, curl examples, the discount flow explained.
- [ ] `DECISIONS.md`: ≥5 decisions in the required template — (1) global counter vs per-customer, (2) mint-gated / redeem-open separation, (3) integer cents, (4) in-memory single-process + concurrency note, (5) layered domain/http split, (6) error contract. Each with Context / Options / Choice / Why.
- [ ] `requests.http`: one request per endpoint covering the full flow.
- [ ] Commit: `add readme, decisions, and request collection`

---

## Self-Review

- **Spec coverage:** cart (T2,T6), checkout+discount apply (T4,T6), generate gate (T3,T6), stats (T5,T6), tests (T2–T6), frontend (T7), README/DECISIONS/collection (T8). All spec items mapped.
- **Placeholders:** none — each task has concrete signatures and test cases.
- **Type consistency:** `Code`, `Cart`, `Order`, `CartItem` defined once in domain and reused; `AppError` shape consistent across tasks; `applyPercent` signature stable.
