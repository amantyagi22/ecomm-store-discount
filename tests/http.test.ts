import { describe, it, expect } from "vitest";
import request from "supertest";
import { createServer } from "../src/http/server.js";

// Each test builds a fresh app so the in-memory store starts empty.
function app() {
  return createServer();
}

describe("full flow over HTTP", () => {
  it("carts → checkout → generate code → discounted checkout → stats", async () => {
    const server = app();

    // Add an item and check out three times to hit the nth-order boundary (n=3).
    for (let i = 1; i <= 3; i++) {
      const add = await request(server)
        .post(`/api/cart/c${i}/items`)
        .send({ productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
      expect(add.status).toBe(200);

      const co = await request(server).post("/api/checkout").send({ cartId: `c${i}` });
      expect(co.status).toBe(200);
      expect(co.body.total).toBe(1000);
    }

    // Now eligible: admin mints a code.
    const gen = await request(server).post("/api/admin/discount-codes").send();
    expect(gen.status).toBe(200);
    const code: string = gen.body.code;
    expect(code).toMatch(/^SAVE10-/);

    // New cart, checkout with the code → 10% off 1000 = 100 off.
    await request(server)
      .post("/api/cart/c4/items")
      .send({ productId: "p1", name: "Mug", unitPrice: 500, quantity: 2 });
    const discounted = await request(server)
      .post("/api/checkout")
      .send({ cartId: "c4", discountCode: code });
    expect(discounted.status).toBe(200);
    expect(discounted.body.discountAmount).toBe(100);
    expect(discounted.body.total).toBe(900);

    // Stats reflect four orders and the one discount.
    const stats = await request(server).get("/api/admin/stats");
    expect(stats.status).toBe(200);
    expect(stats.body.itemsPurchased).toBe(8);
    expect(stats.body.totalRevenue).toBe(1000 * 3 + 900);
    expect(stats.body.totalDiscountGiven).toBe(100);
    expect(stats.body.discountCodes).toHaveLength(1);
  });
});

describe("error responses", () => {
  it("returns 404 with the error envelope for a missing cart", async () => {
    const res = await request(app()).post("/api/checkout").send({ cartId: "ghost" });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("cart_not_found");
    expect(typeof res.body.error.message).toBe("string");
  });

  it("returns 400 when generating a code before eligibility", async () => {
    const res = await request(app()).post("/api/admin/discount-codes").send();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("not_eligible");
  });

  it("rejects add-to-cart with an invalid body", async () => {
    const res = await request(app())
      .post("/api/cart/c1/items")
      .send({ productId: "p1", name: "Mug", unitPrice: -5, quantity: 0 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_body");
  });
});
