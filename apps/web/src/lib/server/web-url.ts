import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

// Where the bot's links point. In production: NEXT_PUBLIC_WEB_URL. In local dev, if
// `pnpm dev:tunnel` is running it writes the tunnel's https URL to <repo>/.dev/tunnel-url,
// and that wins, so Telegram buttons and phones reach this computer. Read on every call
// (cheap), so restarting the tunnel doesn't need a server restart.
const TUNNEL_FILE = path.resolve(process.cwd(), "../../.dev/tunnel-url");

export function webUrl(): string {
  if (process.env.NODE_ENV !== "production") {
    try {
      const url = readFileSync(TUNNEL_FILE, "utf8").trim();
      if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(url)) return url;
    } catch {
      // No tunnel running.
    }
  }
  const url = process.env.NEXT_PUBLIC_WEB_URL;
  if (!url) throw new Error("NEXT_PUBLIC_WEB_URL is not set");
  return url.replace(/\/+$/, "");
}

/** The bot's username without a leading "@" (t.me links break with it), or null if unset. */
export function botUsername(): string | null {
  const name = process.env.TELEGRAM_BOT_USERNAME?.trim().replace(/^@/, "");
  return name ? name : null;
}
