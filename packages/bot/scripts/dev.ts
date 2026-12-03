// Local development only: runs the bot on this computer with long polling, so you can try it
// in a real Telegram group without deploying anything.
//
//   pnpm --filter @kolopot/bot dev
//
// - Reads the repo-root .env (TELEGRAM_BOT_TOKEN, NEXT_PUBLIC_WEB_URL, Solana, Supabase, CoinGecko).
// - Turns on the dev-only /devattach command (never enabled in the webhook).
// - Never prints the bot token or username.
// - Long polling and a webhook can't run at the same time: starting this removes any webhook
//   set on the bot. Re-run the set-webhook script (Prompt 8) after you stop testing locally.
import { getConfig } from "@kolopot/core";
import { canUseUrlButtons, COMMANDS, createBot, createCore, parseBotConfig, redact } from "../src/index";

async function main() {
  const config = parseBotConfig(process.env);
  const core = getConfig(); // validate Solana/CoinGecko/Supabase env up front
  if (!core.supabase) {
    console.error("Supabase isn't configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). The bot needs it for wallet links and circles.");
    process.exit(1);
  }

  const bot = createBot(createCore(), { config, devTools: true });
  await bot.api.setMyCommands([...COMMANDS]);

  if (!canUseUrlButtons(config.webUrl)) {
    console.log(`Note: NEXT_PUBLIC_WEB_URL is a local address (${config.webUrl}). Telegram won't accept it in buttons,`);
    console.log("so the bot puts the links in the message text instead. The pages arrive in Prompt 8.");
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
