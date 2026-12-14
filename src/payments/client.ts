import {
  PaymentProviderError,
  type ChargeRequest,
  type ChargeResult,
  type ProviderResponse,
  type Transport,
} from "./types.js";

export interface PaymentsClientOptions {
  transport: Transport;
  apiKey: string;
}

/**
 * Thin client for the payment provider's charges API.
 *
 * 200 -> succeeded, 402 -> declined (a normal business outcome, not an error),
 * anything else -> PaymentProviderError.
 */
export class PaymentsClient {
  private readonly transport: Transport;
  private readonly apiKey: string;

  constructor(options: PaymentsClientOptions) {
    this.transport = options.transport;
    this.apiKey = options.apiKey;
  }

  async charge(req: ChargeRequest): Promise<ChargeResult> {
    const response = await this.transport({
      method: "POST",
      path: "/v1/charges",
      headers: {
        authorization: `Bearer ${this.apiKey}`,
        "idempotency-key": req.idempotencyKey,
      },
      body: {
        amount: req.amountCents,
        currency: req.currency,
        source: req.cardToken,
      },
    });
    return interpret(response);
  }
}

function interpret(response: ProviderResponse): ChargeResult {
  if (response.status === 200) {
    return { status: "succeeded", chargeId: String(response.body.id) };
  }
  if (response.status === 402) {
    return { status: "declined", declineCode: String(response.body.decline_code ?? "generic_decline") };
  }
  throw new PaymentProviderError(
    `payment provider returned ${response.status}`,
    response.status,
  );
}
