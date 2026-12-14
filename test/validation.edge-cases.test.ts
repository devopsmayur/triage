import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_AMOUNT_CENTS, validateCheckoutRequest } from "../src/validation.js";
import { validOrder } from "./helpers.js";

function errorsFor(overrides: Record<string, unknown>): string[] {
  const result = validateCheckoutRequest({ ...validOrder, ...overrides });
  return result.ok ? [] : result.errors;
}

test("rejects non-object bodies", () => {
  for (const body of [null, "checkout", 42, [validOrder]]) {
    const result = validateCheckoutRequest(body);
    assert.equal(result.ok, false, `expected ${JSON.stringify(body)} to be rejected`);
  }
});

test("amountCents must be a positive integer within the limit", () => {
  assert.equal(errorsFor({ amountCents: 0 }).length, 1);
  assert.equal(errorsFor({ amountCents: -100 }).length, 1);
  assert.equal(errorsFor({ amountCents: 12.5 }).length, 1);
  assert.equal(errorsFor({ amountCents: "4200" }).length, 1);
  assert.equal(errorsFor({ amountCents: MAX_AMOUNT_CENTS + 1 }).length, 1);
  assert.deepEqual(errorsFor({ amountCents: MAX_AMOUNT_CENTS }), []);
  assert.deepEqual(errorsFor({ amountCents: 1 }), []);
});

test("currency must be supported", () => {
  assert.equal(errorsFor({ currency: "JPY" }).length, 1);
  assert.equal(errorsFor({ currency: "usd" }).length, 1);
  assert.deepEqual(errorsFor({ currency: "GBP" }), []);
});

test("cardToken must be a token, never a raw card number", () => {
  assert.equal(errorsFor({ cardToken: "4242424242424242" }).length, 1);
  assert.equal(errorsFor({ cardToken: "tok_short" }).length, 1);
});

test("cartId format is enforced", () => {
  assert.equal(errorsFor({ cartId: "cart_" }).length, 1);
  assert.equal(errorsFor({ cartId: "CART_ABCDEFGH" }).length, 1);
});

test("email is optional but must be valid when present", () => {
  const { email: _omit, ...withoutEmail } = validOrder;
  assert.equal(validateCheckoutRequest(withoutEmail).ok, true);
  assert.equal(errorsFor({ email: "not-an-email" }).length, 1);
});

test("reports every problem at once", () => {
  const result = validateCheckoutRequest({});
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.errors.length, 4);
});
