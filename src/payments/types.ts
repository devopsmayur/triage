import type { Currency } from "../validation.js";

export interface ChargeRequest {
  amountCents: number;
  currency: Currency;
  cardToken: string;
  idempotencyKey: string;
}

export type ChargeResult =
  | { status: "succeeded"; chargeId: string }
  | { status: "declined"; declineCode: string };

/** What the payment provider's HTTP API receives. */
export interface ProviderRequest {
  method: "POST";
  path: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

/** What the payment provider's HTTP API sends back. */
export interface ProviderResponse {
  status: number;
  body: Record<string, unknown>;
}

/** Sends one request to the payment provider. Swapped for a mock in tests and in the demo. */
export type Transport = (req: ProviderRequest) => Promise<ProviderResponse>;

export class PaymentProviderError extends Error {
  constructor(
    message: string,
    readonly providerStatus: number,
  ) {
    super(message);
    this.name = "PaymentProviderError";
  }
}
