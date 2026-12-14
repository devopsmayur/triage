import { logger } from "../logger.js";
import {
  PaymentProviderError,
  type ChargeRequest,
  type ChargeResult,
  type ProviderRequest,
  type ProviderResponse,
  type Transport,
} from "./types.js";

export interface RetryOptions {
  /** Total attempts, including the first one. */
  maxAttempts: number;
  /** Delay before the first retry; doubles on every retry after that. */
  baseDelayMs: number;
}

export interface PaymentsClientOptions {
  transport: Transport;
  apiKey: string;
  retry?: Partial<RetryOptions>;
}

const DEFAULT_RETRY: RetryOptions = { maxAttempts: 3, baseDelayMs: 100 };

/** Statuses that mean our request itself is wrong, so sending it again cannot help. */
const NON_RETRYABLE = new Set([400, 401, 403, 404, 422]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Thin client for the payment provider's charges API.
 *
 * 200 -> succeeded, 402 -> declined (a normal business outcome, not an error),
 * anything else -> PaymentProviderError.
 *
 * Transient failures are retried with exponential backoff. The idempotency key is
 * reused on every attempt, so a retry can never double-charge.
 */
export class PaymentsClient {
  private readonly transport: Transport;
  private readonly apiKey: string;
  private readonly retry: RetryOptions;

  constructor(options: PaymentsClientOptions) {
    this.transport = options.transport;
    this.apiKey = options.apiKey;
    this.retry = { ...DEFAULT_RETRY, ...options.retry };
  }

  async charge(req: ChargeRequest): Promise<ChargeResult> {
    const request: ProviderRequest = {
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
    };

    let response = await this.transport(request);
    for (let attempt = 2; attempt <= this.retry.maxAttempts; attempt++) {
      if (response.status === 200 || NON_RETRYABLE.has(response.status)) break;

      const delayMs = this.retry.baseDelayMs * 2 ** (attempt - 2);
      logger.warn("payments.charge.retry", {
        attempt,
        delayMs,
        previousStatus: response.status,
        request,
      });
      await sleep(delayMs);
      response = await this.transport(request);
    }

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
