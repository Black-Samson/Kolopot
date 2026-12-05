// Local testing from a phone and from Telegram: opens a free Cloudflare quick tunnel to the
// web app on http://localhost:3000 (no account needed), then points the bot's webhook at it.
//
//   pnpm dev:tunnel        (run `pnpm dev:web` in another terminal first)
//
// - Needs `cloudflared` on your PATH (see docs/SETUP.md).
// - Writes the tunnel URL to <repo>/.dev/tunnel-url. In dev, the web app reads it, so every
//   link the bot sends points at the tunnel. No restart needed when the URL changes.
// - The quick-tunnel URL is random and changes every time you start this.
// - Uses the dev bot (TELEGRAM_DEV_BOT_TOKEN), never the production bot on Vercel. See dev-bot.ts.
// - Ctrl+C closes the tunnel, deletes the file and removes the dev bot's webhook (it would
//   point at a dead address). The production bot is never touched.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Api } from "grammy";
import { parseBotConfig, redact } from "../src/index";
import { refuseProductionBot, setWebhook, webhookSecret } from "./webhook-lib";
import { useDevBot } from "./dev-bot";

useDevBot();

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const FILE = join(REPO, ".dev/tunnel-url");
const PORT = Number(process.env.PORT ?? 3000);

const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
const fail = (msg: string) => {
  console.error(redact(msg, token));
  process.exit(1);
};

async function waitUntilReachable(url: string) {
  // A new quick tunnel takes a few seconds to resolve in DNS.
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${url}/api/faucet`, { signal: AbortSignal.timeout(5000) });
      if (r.status < 500) return;
    } catch {
      // not yet
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`The tunnel never answered. Is the web app running on port ${PORT} (pnpm dev:web)?`);
}

async function main() {
  const config = parseBotConfig(process.env);
  webhookSecret(); // fail early with a clear message
  const api = new Api(config.token);
  await refuseProductionBot(api); // before any webhook change, including the delete on Ctrl+C

  try {
    const local = await fetch(`http://localhost:${PORT}/api/faucet`, { signal: AbortSignal.timeout(30000) });
    if (local.status >= 500) console.warn("Warning: the web app answered with an error. Check the dev:web terminal.");
  } catch {
    fail(`Nothing is answering on http://localhost:${PORT}. Start the web app first: pnpm dev:web`);
  }

  const child = spawn("cloudflared", ["tunnel", "--no-autoupdate", "--url", `http://localhost:${PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.on("error", () => fail("Couldn't start cloudflared. Is it installed and on your PATH? See docs/SETUP.md."));

  let url: string | null = null;
  const onOutput = (chunk: Buffer) => {
    if (url) return;
    const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(chunk.toString());
    if (!m) return;
    url = m[0];
    void (async () => {
      mkdirSync(dirname(FILE), { recursive: true });
      writeFileSync(FILE, url + "\n");
      console.log(`\nTunnel: ${url}  →  http://localhost:${PORT}`);
      console.log("Waiting for it to come online…");
      await waitUntilReachable(url);
      const hook = await setWebhook(api, url);
      console.log(`Telegram webhook → ${hook}`);
      console.log("\n✅ Ready. The bot now runs inside the web app (pnpm dev:web) through this tunnel.");
      console.log("   Open this on your phone or PC to check:", `${url}/c/<circle>/pay`);
      console.log("   Keep this terminal open. Ctrl+C to stop.\n");
    })().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
  };
  child.stdout.on("data", onOutput);
  child.stderr.on("data", onOutput);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    console.log("\nClosing the tunnel and removing the webhook…");
    rmSync(FILE, { force: true });
    await api.deleteWebhook().catch(() => undefined);
    child.kill("SIGTERM");
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
  child.on("exit", (code) => {
    if (!stopping) {
      rmSync(FILE, { force: true });
      fail(`cloudflared stopped (exit code ${code}).`);
    }
  });
}

main().catch((e: unknown) => fail(e instanceof Error ? e.message : String(e)));
