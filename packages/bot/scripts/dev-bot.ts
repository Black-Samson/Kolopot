// Local testing uses a separate Telegram bot (TELEGRAM_DEV_BOT_TOKEN / TELEGRAM_DEV_BOT_USERNAME
// in .env), so pointing a webhook at a tunnel or long polling never steals the production bot,
// which lives on Vercel. Call this first in every dev-only script.
//
// There is no override: without a dev token the script stops. Scripts also call
// refuseProductionBot() (webhook-lib.ts), which asks Telegram whose token it is, so pasting the
// production token into TELEGRAM_DEV_BOT_TOKEN is refused too.
export function useDevBot(): void {
  const dev = process.env.TELEGRAM_DEV_BOT_TOKEN?.trim();
  if (dev) {
    process.env.TELEGRAM_BOT_TOKEN = dev;
    process.env.TELEGRAM_BOT_USERNAME = process.env.TELEGRAM_DEV_BOT_USERNAME ?? "";
    console.log("Using the dev bot (TELEGRAM_DEV_BOT_TOKEN).");
    return;
  }
  console.error(
    "No TELEGRAM_DEV_BOT_TOKEN in .env. Local scripts never use the production bot.\n" +
      "Create a second bot in @BotFather and put its token in TELEGRAM_DEV_BOT_TOKEN (see docs/LOCAL-TESTING.md).",
  );
  process.exit(1);
}
