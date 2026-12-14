// Demo switches for the helper. The traffic generator re-reads this file every second,
// so flipping a flag takes effect without a restart.
//
//   npm run incident:on      -> a surge of declined cards (the condition PR B mishandles)
//   npm run incident:off     -> back to normal traffic
//   npm run incident:status
//   npx tsx scripts/flags.ts force on   -> fallback: provider outage that errors on ANY code version

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export interface DemoFlags {
  /** Surge of declined cards. Harmless on code that treats a decline as a decline. */
  incident: boolean;
  /** Fallback: provider returns 503s, which errors regardless of which code is deployed. */
  force: boolean;
}

export const FLAGS_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", ".demo-flags.json");

export function readFlags(): DemoFlags {
  const defaults: DemoFlags = { incident: false, force: false };
  if (!existsSync(FLAGS_PATH)) return defaults;
  try {
    return { ...defaults, ...JSON.parse(readFileSync(FLAGS_PATH, "utf8")) };
  } catch {
    return defaults;
  }
}

function writeFlags(flags: DemoFlags): void {
  writeFileSync(FLAGS_PATH, JSON.stringify(flags, null, 2) + "\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [name, value] = process.argv.slice(2);
  const flags = readFlags();
  if (name === "incident" || name === "force") {
    if (value !== "on" && value !== "off") {
      console.error(`usage: flags.ts ${name} on|off`);
      process.exit(1);
    }
    flags[name] = value === "on";
    writeFlags(flags);
  } else if (name !== "status") {
    console.error("usage: flags.ts incident on|off | force on|off | status");
    process.exit(1);
  }
  console.log(`incident: ${flags.incident ? "ON" : "off"}   force: ${flags.force ? "ON" : "off"}`);
}
