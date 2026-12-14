// Local HTTP server: `npm start`, then
//   curl -s localhost:3000/checkout -H 'content-type: application/json' \
//     -d '{"cartId":"cart_ABCDEFGH","amountCents":4200,"currency":"USD","cardToken":"tok_visa4242abcd"}'

import { createServer } from "node:http";
import { handleCheckout } from "./app.js";
import { logger } from "./logger.js";
import { PaymentsClient } from "./payments/client.js";
import { createMockTransport } from "./payments/mockProvider.js";

const port = Number(process.env.PORT ?? 3000);

const payments = new PaymentsClient({
  apiKey: process.env.PAYMENTS_API_KEY ?? "sk_test_demo_only",
  transport: createMockTransport({
    declineRate: () => Number(process.env.DEMO_DECLINE_RATE ?? 0.03),
    latencyMs: 20,
  }),
});

const server = createServer(async (req, res) => {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  if (req.method === "GET" && req.url === "/health") {
    return send(200, { ok: true });
  }

  if (req.method === "POST" && req.url === "/checkout") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return send(400, { error: "invalid_json" });
    }
    try {
      const result = await handleCheckout(body, { payments });
      return send(result.status, result.body);
    } catch (err) {
      logger.error("checkout.unhandled", { error: String(err) });
      return send(500, { error: "internal_error" });
    }
  }

  send(404, { error: "not_found" });
});

server.listen(port, () => logger.info("server.listening", { port }));
