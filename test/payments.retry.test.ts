import { test } from "node:test";
import assert from "node:assert/strict";
import { PaymentsClient } from "../src/payments/client.js";
import { PaymentProviderError } from "../src/payments/types.js";
import { scriptedTransport } from "./helpers.js";

process.env.LOG_LEVEL = "silent";

const charge = {
  amountCents: 4200,
  currency: "USD" as const,
  cardToken: "tok_visa4242abcdef",
  idempotencyKey: "cart_ABCDEFGH1234:1",
};
const noDelay = { baseDelayMs: 0 };

test("retries a transient 503 and then succeeds", async () => {
  const { transport, calls } = scriptedTransport([
    { status: 503, body: {} },
    { status: 200, body: { id: "ch_after_retry" } },
  ]);
  const client = new PaymentsClient({ transport, apiKey: "sk_test_x", retry: noDelay });

  const result = await client.charge(charge);

  assert.deepEqual(result, { status: "succeeded", chargeId: "ch_after_retry" });
  assert.equal(calls.length, 2);
});

test("reuses the idempotency key on every attempt", async () => {
  const { transport, calls } = scriptedTransport([
    { status: 503, body: {} },
    { status: 503, body: {} },
    { status: 200, body: { id: "ch_1" } },
  ]);
  const client = new PaymentsClient({ transport, apiKey: "sk_test_x", retry: noDelay });

  await client.charge(charge);

  const keys = new Set(calls.map((c) => c.headers["idempotency-key"]));
  assert.equal(keys.size, 1);
});

test("gives up after maxAttempts", async () => {
  const { transport, calls } = scriptedTransport([{ status: 503, body: {} }]);
  const client = new PaymentsClient({ transport, apiKey: "sk_test_x", retry: { ...noDelay, maxAttempts: 3 } });

  await assert.rejects(() => client.charge(charge), PaymentProviderError);
  assert.equal(calls.length, 3);
});

test("does not retry a malformed request", async () => {
  const { transport, calls } = scriptedTransport([{ status: 400, body: {} }]);
  const client = new PaymentsClient({ transport, apiKey: "sk_test_x", retry: noDelay });

  await assert.rejects(() => client.charge(charge), PaymentProviderError);
  assert.equal(calls.length, 1);
});
