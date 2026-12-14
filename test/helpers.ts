import type { ProviderRequest, ProviderResponse, Transport } from "../src/payments/types.js";

/** A transport that replays canned responses in order and records every request. */
export function scriptedTransport(responses: ProviderResponse[]) {
  const calls: ProviderRequest[] = [];
  const transport: Transport = async (req) => {
    calls.push(req);
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    return next;
  };
  return { transport, calls };
}

export const validOrder = {
  cartId: "cart_ABCDEFGH1234",
  amountCents: 4200,
  currency: "USD",
  cardToken: "tok_visa4242abcdef",
  email: "shopper@example.com",
};
