// Telegram webhook. Telegram POSTs every update here; grammY runs the bot's handlers.
// Telegram sends back the secret we gave setWebhook in X-Telegram-Bot-Api-Secret-Token:
// anything without it is refused before the bot sees it.
import { timingSafeEqual } from "node:crypto";
import { webhookCallback } from "grammy";
import { getBot, log } from "@/lib/server/telegram";

// One handler per bot instance (the bot is rebuilt if the dev tunnel URL changes).
const handlers = new WeakMap<object, (req: Request) => Promise<Response>>();

function secretMatches(given: string | null): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request): Promise<Response> {
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"))) {
    return new Response("Unauthorized", { status: 401 });
  }
  try {
    // Every handler has its own error boundary (see packages/bot), so a failing command
    // still answers 200 and Telegram doesn't resend the update.
    const bot = getBot();
    let handler = handlers.get(bot);
    if (!handler) {
      handler = webhookCallback(bot, "std/http", {
        secretToken: process.env.TELEGRAM_WEBHOOK_SECRET,
        onTimeout: "return",
        timeoutMilliseconds: 25_000,
      });
      handlers.set(bot, handler);
    }
    return await handler(req);
  } catch (e) {
    log(`telegram webhook: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    // 200 anyway: a 5xx makes Telegram retry the same update again and again.
    return new Response("ok");
  }
}
