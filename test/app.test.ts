import { test } from "node:test";
import assert from "node:assert/strict";
import { handleCheckout } from "../src/app.js";
import { PaymentsClient } from "../src/payments/client.js";
import { scriptedTransport, validOrder } from "./helpers.js";

process.env.LOG_LEVEL = "silent";

test("POST /checkout returns 200 when the charge succeeds", async () => {
  const { transport } = scriptedTransport([{ status: 200, body: { id: "ch_1" } }]);
  const payments = new PaymentsClient({ transport, apiKey: "sk_test_x" });

  const res = await handleCheckout(validOrder, { payments });

  assert.equal(res.status, 200);
  assert.equal(res.body.status, "paid");
});

test("POST /checkout returns 400 for an invalid body", async () => {
  const { transport, calls } = scriptedTransport([{ status: 200, body: { id: "ch_1" } }]);
  const payments = new PaymentsClient({ transport, apiKey: "sk_test_x" });

  const res = await handleCheckout({ cartId: "nope" }, { payments });

  assert.equal(res.status, 400);
  assert.equal(calls.length, 0, "provider must not be called for invalid input");
});

test("POST /checkout returns 502 when the provider is down", async () => {
  const { transport } = scriptedTransport([{ status: 500, body: {} }]);
  const payments = new PaymentsClient({ transport, apiKey: "sk_test_x" });

  const res = await handleCheckout(validOrder, { payments });

  assert.equal(res.status, 502);
});
