// Shared by set-webhook.ts, tunnel.ts and dev.ts. Never prints the bot token or webhook secret.
import { Api } from "grammy";
import { COMMANDS } from "../src/index";

/** The deployed bot and the only webhook it may ever have. */
export const PRODUCTION_BOT_USERNAME = "Kolopot_bot";
export const PRODUCTION_WEBHOOK_URL = "https://kolopot.vercel.app/api/telegram";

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

/** True if this token belongs to the production bot. Asks Telegram (getMe), so it holds even if the
 *  production token was pasted into TELEGRAM_DEV_BOT_TOKEN by mistake. */
export async function isProductionBot(api: Api): Promise<boolean> {
  const me = await api.getMe();
  return (me.username ?? "").toLowerCase() === PRODUCTION_BOT_USERNAME.toLowerCase();
}

/** Stop a dev-only script before it touches the production bot (webhook, long polling, deletes). */
export async function refuseProductionBot(api: Api): Promise<void> {
  if (await isProductionBot(api)) {
    throw new Error(
      `This token is the production bot (@${PRODUCTION_BOT_USERNAME}). Local scripts never touch it.\n` +
        "Put a separate bot's token from @BotFather in TELEGRAM_DEV_BOT_TOKEN (see docs/LOCAL-TESTING.md).",
    );
  }
}

/** Point the bot's webhook at <baseUrl>/api/telegram, with the secret, and register the command menu.
 *  The production bot may only ever be pointed at PRODUCTION_WEBHOOK_URL, and keeps its pending updates. */
export async function setWebhook(api: Api, baseUrl: string): Promise<string> {
  const url = `${baseUrl.replace(/\/+$/, "")}/api/telegram`;
  if (!url.startsWith("https://")) throw new Error("Telegram only delivers webhooks to https:// URLs.");
  const production = await isProductionBot(api);
  if (production && url !== PRODUCTION_WEBHOOK_URL) {
    throw new Error(`The production bot's webhook can only be ${PRODUCTION_WEBHOOK_URL}. Refusing to point it at ${url}.`);
  }
  await api.setWebhook(url, {
    secret_token: webhookSecret(),
    allowed_updates: ["message"],
    drop_pending_updates: !production,
  });
  await api.setMyCommands([...COMMANDS]);
  return url;
}
