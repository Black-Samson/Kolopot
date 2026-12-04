import "server-only";
import { Api } from "grammy";
import { createBot, createCore, createNotifier, createSender, parseBotConfig, redact, type BotConfig, type BotCore, type Notifier } from "@kolopot/bot";
import { webUrl } from "./web-url";

// One bot, notifier and core per server instance, rebuilt only if the web URL changes
// (local dev: the tunnel restarted with a new address).
let cache: { url: string; config: BotConfig; core: BotCore; notifier: Notifier; bot: ReturnType<typeof createBot>; api: Api } | undefined;

export const log = (msg: string) => console.error(redact(msg, process.env.TELEGRAM_BOT_TOKEN ?? ""));

function get() {
  const url = webUrl();
  if (!cache || cache.url !== url) {
    const config = parseBotConfig({ ...process.env, NEXT_PUBLIC_WEB_URL: url });
    const core = createCore(log);
    const api = new Api(config.token);
    cache = {
      url,
      config,
      core,
      api,
      notifier: createNotifier(core, config, { api }),
      // /devattach and /devdetach only in local development (`next dev` through the tunnel).
      // On Vercel NODE_ENV is "production", so they don't exist there.
      bot: createBot(core, { config, log, devTools: process.env.NODE_ENV === "development" }),
    };
  }
  return cache;
}

export const getBot = () => get().bot;
export const getNotifier = () => get().notifier;
export const getBotConfig = () => get().config;

/** Send a private message to a user. Best effort: they may not have started the bot. */
export async function dm(userId: number, message: { text: string; buttons: { text: string; url: string }[] }): Promise<void> {
  const { api, config } = get();
  try {
    await createSender(api, config.webUrl).send(userId, message);
  } catch (e) {
    log(`DM to user failed: ${e instanceof Error ? e.message : String(e)}`);
  }
}
