// Input validation for POST /checkout.

export const SUPPORTED_CURRENCIES = ["USD", "EUR", "GBP"] as const;
export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

/** Largest single charge we accept, in minor units (10,000.00). */
export const MAX_AMOUNT_CENTS = 1_000_000;

const CART_ID = /^cart_[A-Za-z0-9]{8,32}$/;
const CARD_TOKEN = /^tok_[A-Za-z0-9]{12,40}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CheckoutRequest {
  cartId: string;
  amountCents: number;
  currency: Currency;
  cardToken: string;
  email?: string;
}

export type ValidationResult =
  | { ok: true; value: CheckoutRequest }
  | { ok: false; errors: string[] };

export function validateCheckoutRequest(input: unknown): ValidationResult {
  const errors: string[] = [];

  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, errors: ["body must be a JSON object"] };
  }
  const body = input as Record<string, unknown>;

  if (typeof body.cartId !== "string" || !CART_ID.test(body.cartId)) {
    errors.push("cartId must look like cart_XXXXXXXX");
  }

  if (
    typeof body.amountCents !== "number" ||
    !Number.isInteger(body.amountCents) ||
    body.amountCents <= 0 ||
    body.amountCents > MAX_AMOUNT_CENTS
  ) {
    errors.push(`amountCents must be an integer between 1 and ${MAX_AMOUNT_CENTS}`);
  }

  if (
    typeof body.currency !== "string" ||
    !(SUPPORTED_CURRENCIES as readonly string[]).includes(body.currency)
  ) {
    errors.push(`currency must be one of ${SUPPORTED_CURRENCIES.join(", ")}`);
  }

  if (typeof body.cardToken !== "string" || !CARD_TOKEN.test(body.cardToken)) {
    errors.push("cardToken must be a tokenized card (tok_...)");
  }

  if (body.email !== undefined && (typeof body.email !== "string" || !EMAIL.test(body.email))) {
    errors.push("email must be a valid address");
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      cartId: body.cartId as string,
      amountCents: body.amountCents as number,
      currency: body.currency as Currency,
      cardToken: body.cardToken as string,
      email: body.email as string | undefined,
    },
  };
}
