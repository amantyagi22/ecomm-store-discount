import { describe, it, expect } from "vitest";
import { createStore } from "../src/domain/store.js";
import { generateCode, validateCode } from "../src/domain/discount.js";
import { AppError } from "../src/domain/errors.js";

const opts = { nthOrder: 3, percent: 10 };

describe("generateCode", () => {
  it("refuses to mint when no orders have been placed", () => {
    const store = createStore();
    expect(() => generateCode(store, opts)).toThrowError(AppError);
  });

  it("mints a code at the nth-order boundary", () => {
    const store = createStore();
    store.orderCount = 3;
    const code = generateCode(store, opts);
    expect(code.percentOff).toBe(10);
    expect(code.used).toBe(false);
    expect(code.generatedAtOrderCount).toBe(3);
    expect(store.codes.get(code.code)).toBe(code);
  });

  it("refuses a second code while one is still unused", () => {
    const store = createStore();
    store.orderCount = 3;
    generateCode(store, opts);
    expect(() => generateCode(store, opts)).toThrowError(/outstanding/i);
  });

  it("refuses to mint off the boundary", () => {
    const store = createStore();
    store.orderCount = 4;
    expect(() => generateCode(store, opts)).toThrowError(AppError);
  });
});

describe("validateCode", () => {
  it("rejects an unknown code", () => {
    const store = createStore();
    expect(() => validateCode(store, "NOPE")).toThrowError(AppError);
  });

  it("rejects a used code", () => {
    const store = createStore();
    store.orderCount = 3;
    const code = generateCode(store, opts);
    code.used = true;
    expect(() => validateCode(store, code.code)).toThrowError(/used/i);
  });

  it("returns a valid unused code", () => {
    const store = createStore();
    store.orderCount = 3;
    const code = generateCode(store, opts);
    expect(validateCode(store, code.code)).toBe(code);
  });
});
