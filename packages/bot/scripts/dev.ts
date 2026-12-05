// Local development only: runs the bot on this computer with long polling, so you can try it
// in a real Telegram group without deploying anything.
//
//   pnpm --filter @kolopot/bot dev
//
// - Reads the repo-root .env (TELEGRAM_BOT_TOKEN, NEXT_PUBLIC_WEB_URL, Solana, Supabase, CoinGecko).
// - Turns on the dev-only /devattach command (never enabled in the webhook).
// - Never prints the bot token or username.
// - If `pnpm dev:tunnel` is running, links use the tunnel URL (from <repo>/.dev/tunnel-url).
// - Uses the dev bot (TELEGRAM_DEV_BOT_TOKEN), never the production bot on Vercel. See dev-bot.ts.
// - Long polling and a webhook can't run at the same time: starting this removes the dev bot's
//   webhook (the one dev:tunnel sets). Usually you want dev:tunnel instead, which runs the real
//   webhook route; use this one only to test the bot without the website.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig } from "@kolopot/core";
import { canUseUrlButtons, COMMANDS, createBot, createCore, parseBotConfig, redact } from "../src/index";
import { useDevBot } from "./dev-bot";
import { refuseProductionBot } from "./webhook-lib";

useDevBot();

function tunnelUrl(): string | null {
  const file = join(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), ".dev/tunnel-url");
  try {
    const url = readFileSync(file, "utf8").trim();
    return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url) ? url : null;
  } catch {
    return null;
  }
}

async function main() {
  const tunnel = tunnelUrl();
  const config = parseBotConfig({ ...process.env, ...(tunnel ? { NEXT_PUBLIC_WEB_URL: tunnel } : {}) });
  if (tunnel) console.log(`Links point at the tunnel: ${tunnel}`);
  const core = getConfig(); // validate Solana/CoinGecko/Supabase env up front
  if (!core.supabase) {
    console.error("Supabase isn't configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). The bot needs it for wallet links and circles.");
    process.exit(1);
  }

  const bot = createBot(createCore(), { config, devTools: true });
  await refuseProductionBot(bot.api); // long polling removes the webhook: never on the production bot
  await bot.api.setMyCommands([...COMMANDS]);

  if (!canUseUrlButtons(config.webUrl)) {
    console.log(`Note: NEXT_PUBLIC_WEB_URL is a local address (${config.webUrl}). Telegram won't accept it in buttons,`);
    console.log("so the bot puts the links in the message text instead. Run `pnpm dev:tunnel` for real buttons.");
  }

  const stop = () => {
    console.log("\nStopping…");
    void bot.stop();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  await bot.start({
    drop_pending_updates: true,
    onStart: () => console.log("Kolopot bot is running on this computer (long polling, dev tools on). Press Ctrl+C to stop."),
  });
}

main().catch((e: unknown) => {
  const token = process.env.TELEGRAM_BOT_TOKEN ?? "";
  console.error(redact(e instanceof Error ? (e.stack ?? e.message) : String(e), token));
  process.exit(1);
});
