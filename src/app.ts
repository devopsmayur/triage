import { randomUUID } from "node:crypto";
import { logger } from "./logger.js";
import { PaymentsClient } from "./payments/client.js";
import { PaymentProviderError } from "./payments/types.js";
import { validateCheckoutRequest } from "./validation.js";

export interface AppDeps {
  payments: PaymentsClient;
}

export interface AppResponse {
  status: number;
  body: Record<string, unknown>;
}

/**
 * Handles POST /checkout. Kept free of HTTP plumbing so tests and the demo traffic
 * generator can call it directly.
 *
 *   400 invalid request, 200 paid, 402 declined, 502 payment provider failure.
 */
export async function handleCheckout(input: unknown, deps: AppDeps): Promise<AppResponse> {
  const validation = validateCheckoutRequest(input);
  if (!validation.ok) {
    return { status: 400, body: { error: "invalid_request", details: validation.errors } };
  }
  const order = validation.value;

  try {
    const result = await deps.payments.charge({
      amountCents: order.amountCents,
      currency: order.currency,
      cardToken: order.cardToken,
      idempotencyKey: `${order.cartId}:${randomUUID()}`,
    });

    if (result.status === "declined") {
      logger.info("checkout.declined", { cartId: order.cartId, declineCode: result.declineCode });
      return { status: 402, body: { status: "declined", declineCode: result.declineCode } };
    }

    logger.info("checkout.paid", { cartId: order.cartId, chargeId: result.chargeId });
    return { status: 200, body: { status: "paid", chargeId: result.chargeId } };
  } catch (err) {
    if (err instanceof PaymentProviderError) {
      logger.error("checkout.provider_error", {
        cartId: order.cartId,
        providerStatus: err.providerStatus,
      });
      return { status: 502, body: { error: "payment_provider_unavailable" } };
    }
    throw err;
  }
}
