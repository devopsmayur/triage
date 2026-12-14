// In-process stand-in for the payment provider, used by tests, local runs and the demo
// traffic generator. Behaviour is controlled by plain options so the demo helper can
// change it at runtime (see scripts/flags.ts).

import { createHash, randomUUID } from "node:crypto";
import type { ProviderRequest, ProviderResponse, Transport } from "./types.js";

export interface MockProviderOptions {
  /** Share of cards (0..1) the provider declines. Decided per card, so a declined card stays declined on retry. */
  declineRate: () => number;
  /** Share of calls (0..1) that fail with a transient 503. */
  transientErrorRate?: () => number;
  /** Artificial latency per call, in ms. */
  latencyMs?: number;
}

/** Maps a card token to a stable number in [0, 1). */
function cardBucket(token: string): number {
  const digest = createHash("sha256").update(token).digest();
  return digest.readUInt32BE(0) / 0x1_0000_0000;
}

export function createMockTransport(options: MockProviderOptions): Transport {
  // Like real card networks, the provider rate-limits repeat attempts on a card it has
  // just declined: the second try gets a 429 instead of another 402.
  const recentlyDeclined = new Map<string, number>();
  const VELOCITY_WINDOW_MS = 60_000;

  return async (req: ProviderRequest): Promise<ProviderResponse> => {
    if (options.latencyMs) {
      await new Promise((resolve) => setTimeout(resolve, options.latencyMs));
    }

    if (!req.headers.authorization?.startsWith("Bearer ")) {
      return { status: 401, body: { error: "missing api key" } };
    }

    const transientRate = options.transientErrorRate?.() ?? 0;
    if (transientRate > 0 && Math.random() < transientRate) {
      return { status: 503, body: { error: "provider temporarily unavailable" } };
    }

    const source = String(req.body.source ?? "");
    const declinedAt = recentlyDeclined.get(source);
    if (declinedAt !== undefined && Date.now() - declinedAt < VELOCITY_WINDOW_MS) {
      return { status: 429, body: { error: "card_velocity_exceeded" } };
    }

    if (cardBucket(source) < options.declineRate()) {
      if (recentlyDeclined.size > 50_000) recentlyDeclined.clear();
      recentlyDeclined.set(source, Date.now());
      return { status: 402, body: { error: "card_declined", decline_code: "insufficient_funds" } };
    }

    return { status: 200, body: { id: `ch_${randomUUID().replaceAll("-", "").slice(0, 20)}` } };
  };
}
