// Demo traffic generator for checkout-api.
//
// Drives the checked-out code (src/app.ts and src/payments/client.ts) with synthetic
// checkouts against the mock payment provider, counts requests and 5xx errors, and
// sends both to Datadog as count metrics every 10 seconds:
//
//   checkout_api.requests   checkout_api.errors   checkout_api.declines
//   tags: service:checkout-api, env:demo, version:<git sha>
//
// Run it from a checkout of `main` that matches what is "deployed":
//   DD_API_KEY=... DD_SITE=datadoghq.eu npm run traffic
// Without DD_API_KEY it runs in dry-run mode and only prints the numbers.
//
// Options: --rps <n> (default 10)   --minutes <n> (default 90)

import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { handleCheckout } from "../src/app.js";
import { PaymentsClient } from "../src/payments/client.js";
import { createMockTransport } from "../src/payments/mockProvider.js";
import { readFlags, type DemoFlags } from "./flags.js";

process.env.LOG_LEVEL ??= "silent";

const NORMAL_DECLINE_RATE = 0.01;
const INCIDENT_DECLINE_RATE = 0.3;
const FORCE_OUTAGE_RATE = 0.4;
const FLUSH_SECONDS = 10;

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? Number(process.argv[i + 1]) : fallback;
}
const rps = arg("rps", 10);
const minutes = arg("minutes", 90);

const apiKey = process.env.DD_API_KEY;
const site = process.env.DD_SITE ?? "datadoghq.com";
const version = (() => {
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "local";
  }
})();

let flags: DemoFlags = readFlags();
setInterval(() => (flags = readFlags()), 1000).unref();

const payments = new PaymentsClient({
  apiKey: "sk_test_demo_only",
  transport: createMockTransport({
    declineRate: () => (flags.incident ? INCIDENT_DECLINE_RATE : NORMAL_DECLINE_RATE),
    transientErrorRate: () => (flags.force ? FORCE_OUTAGE_RATE : 0),
    latencyMs: 15,
  }),
});

const window = { requests: 0, errors: 0, declines: 0 };

function randomOrder() {
  return {
    cartId: `cart_${randomBytes(6).toString("hex")}`,
    amountCents: 500 + Math.floor(Math.random() * 20_000),
    currency: "GBP",
    cardToken: `tok_${randomBytes(10).toString("hex")}`,
  };
}

async function oneCheckout() {
  let status: number;
  try {
    status = (await handleCheckout(randomOrder(), { payments })).status;
  } catch {
    status = 500;
  }
  window.requests++;
  if (status >= 500) window.errors++;
  if (status === 402) window.declines++;
}

async function flush() {
  const { requests, errors, declines } = window;
  window.requests = window.errors = window.declines = 0;
  const rate = requests ? ((errors / requests) * 100).toFixed(1) : "0.0";
  const mode = flags.force ? "FORCED OUTAGE" : flags.incident ? "DECLINE SURGE" : "normal";
  console.log(
    `${new Date().toLocaleTimeString()}  [${mode}]  requests=${requests}  declines=${declines}  errors=${errors}  error_rate=${rate}%`,
  );
  if (!apiKey) return;

  const timestamp = Math.floor(Date.now() / 1000);
  const tags = ["service:checkout-api", "env:demo", `version:${version}`];
  const series = (
    [
      ["checkout_api.requests", requests],
      ["checkout_api.errors", errors],
      ["checkout_api.declines", declines],
    ] as const
  ).map(([metric, value]) => ({
    metric,
    type: 1, // count
    interval: FLUSH_SECONDS,
    points: [{ timestamp, value }],
    tags,
  }));

  try {
    const res = await fetch(`https://api.${site}/api/v2/series`, {
      method: "POST",
      headers: { "content-type": "application/json", "DD-API-KEY": apiKey },
      body: JSON.stringify({ series }),
    });
    if (!res.ok) console.error(`  Datadog rejected metrics: ${res.status} ${await res.text()}`);
  } catch (err) {
    console.error(`  could not reach Datadog: ${String(err)}`);
  }
}

console.log(
  `checkout-api traffic: ${rps} req/s for ${minutes} min, code version ${version}, ` +
    (apiKey ? `sending metrics to ${site}` : "DRY RUN (set DD_API_KEY to send metrics)"),
);

const tickMs = 100;
let carry = 0;
const ticker = setInterval(() => {
  carry += (rps * tickMs) / 1000;
  while (carry >= 1) {
    carry -= 1;
    void oneCheckout();
  }
}, tickMs);
const flusher = setInterval(() => void flush(), FLUSH_SECONDS * 1000);

const stop = async () => {
  clearInterval(ticker);
  clearInterval(flusher);
  await flush();
  process.exit(0);
};
setTimeout(stop, minutes * 60_000);
process.on("SIGINT", stop);
