import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCheckoutRequest } from "../src/validation.js";
import { validOrder } from "./helpers.js";

test("accepts a well-formed checkout request", () => {
  const result = validateCheckoutRequest(validOrder);
  assert.equal(result.ok, true);
});

test("rejects a request with a missing card token", () => {
  const { cardToken: _omit, ...rest } = validOrder;
  const result = validateCheckoutRequest(rest);
  assert.equal(result.ok, false);
});
