// Local testing uses a separate Telegram bot (TELEGRAM_DEV_BOT_TOKEN / TELEGRAM_DEV_BOT_USERNAME
// in .env), so pointing a webhook at a tunnel or long polling never steals the production bot,
// which lives on Vercel. Call this first in every dev-only script.
//
// Without a dev token the script stops, unless you pass --prod-bot (it then takes over the
// production bot until you run `pnpm --filter @kolopot/bot set-webhook <production URL>`).
export function useDevBot(): void {
  const dev = process.env.TELEGRAM_DEV_BOT_TOKEN?.trim();
  if (dev) {
    process.env.TELEGRAM_BOT_TOKEN = dev;
    process.env.TELEGRAM_BOT_USERNAME = process.env.TELEGRAM_DEV_BOT_USERNAME ?? "";
    console.log("Using the dev bot (TELEGRAM_DEV_BOT_TOKEN).");
    return;
  }
  if (process.argv.includes("--prod-bot")) {
    console.warn("Warning: using the PRODUCTION bot. The deployed bot stops answering until you run");
    console.warn("  pnpm --filter @kolopot/bot set-webhook <production URL>");
    return;
  }
  console.error(
    "No TELEGRAM_DEV_BOT_TOKEN in .env. Local testing would take the production bot away from Vercel.\n" +
      "Create a second bot in @BotFather and put its token in TELEGRAM_DEV_BOT_TOKEN (see docs/LOCAL-TESTING.md),\n" +
      "or pass --prod-bot if you really mean to use the production bot.",
  );
  process.exit(1);
}
