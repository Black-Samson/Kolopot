// Point the Telegram bot at the deployed web app (production), or inspect / remove the webhook.
//
//   pnpm --filter @kolopot/bot set-webhook                 # uses NEXT_PUBLIC_WEB_URL
//   pnpm --filter @kolopot/bot set-webhook https://x.app   # a specific base URL
//   pnpm --filter @kolopot/bot set-webhook --info
//   pnpm --filter @kolopot/bot set-webhook --delete
//
// The webhook carries TELEGRAM_WEBHOOK_SECRET; Telegram sends it back on every update and
// /api/telegram refuses requests without it. Never prints the token or the secret.
import { Api } from "grammy";
import { parseBotConfig, redact } from "../src/index";
import { setWebhook } from "./webhook-lib";

async function main() {
  const config = parseBotConfig(process.env);
  const api = new Api(config.token);
  const arg = process.argv[2];

  if (arg === "--delete") {
    await api.deleteWebhook();
    console.log("Webhook removed. The bot won't answer until you set it again (or run the long-polling dev bot).");
    return;
  }
  if (arg !== "--info") {
    const url = await setWebhook(api, arg ?? config.webUrl);
    console.log(`Webhook set to ${url} (with the secret token). Command menu updated.`);
  }
  const info = await api.getWebhookInfo();
  console.log(`Current webhook: ${info.url || "(none)"}`);
  console.log(`Pending updates: ${info.pending_update_count}`);
  if (info.last_error_message) {
    console.log(`Last error from Telegram: ${info.last_error_message} (${new Date((info.last_error_date ?? 0) * 1000).toISOString()})`);
  }
}

main().catch((e: unknown) => {
  console.error(redact(e instanceof Error ? e.message : String(e), process.env.TELEGRAM_BOT_TOKEN ?? ""));
  process.exit(1);
});
