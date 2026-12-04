// Shared by set-webhook.ts and tunnel.ts. Never prints the bot token or webhook secret.
import { Api } from "grammy";
import { COMMANDS } from "../src/index";

export function webhookSecret(): string {
  const s = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  // Telegram allows 1-256 characters: A-Z a-z 0-9 _ -
  if (!/^[A-Za-z0-9_-]{16,256}$/.test(s) || /^generate_/.test(s)) {
    throw new Error(
      "TELEGRAM_WEBHOOK_SECRET must be 16-256 characters of A-Z, a-z, 0-9, _ or -. Generate one with:\n" +
        "  node -e \"console.log(require('crypto').randomBytes(32).toString('base64url'))\"",
    );
  }
  return s;
}

/** Point the bot's webhook at <baseUrl>/api/telegram, with the secret, and register the command menu. */
export async function setWebhook(api: Api, baseUrl: string): Promise<string> {
  const url = `${baseUrl.replace(/\/+$/, "")}/api/telegram`;
  if (!url.startsWith("https://")) throw new Error("Telegram only delivers webhooks to https:// URLs.");
  await api.setWebhook(url, { secret_token: webhookSecret(), allowed_updates: ["message"], drop_pending_updates: true });
  await api.setMyCommands([...COMMANDS]);
  return url;
}
