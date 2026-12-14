import { test } from "node:test";
import assert from "node:assert/strict";
import { PaymentsClient } from "../src/payments/client.js";
import { PaymentProviderError } from "../src/payments/types.js";
import { scriptedTransport } from "./helpers.js";

const charge = {
  amountCents: 4200,
  currency: "USD" as const,
  cardToken: "tok_visa4242abcdef",
  idempotencyKey: "cart_ABCDEFGH1234:1",
};

test("returns succeeded with the provider's charge id", async () => {
  const { transport, calls } = scriptedTransport([{ status: 200, body: { id: "ch_123" } }]);
  const client = new PaymentsClient({ transport, apiKey: "sk_test_x" });

  const result = await client.charge(charge);

  assert.deepEqual(result, { status: "succeeded", chargeId: "ch_123" });
  assert.equal(calls[0].headers["idempotency-key"], charge.idempotencyKey);
});

test("throws PaymentProviderError when the provider keeps failing", async () => {
  const { transport } = scriptedTransport([{ status: 500, body: {} }]);
  const client = new PaymentsClient({ transport, apiKey: "sk_test_x" });

  await assert.rejects(() => client.charge(charge), PaymentProviderError);
});
