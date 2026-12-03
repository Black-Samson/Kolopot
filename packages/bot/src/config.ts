// Bot configuration from env, validated with Zod. Errors name the variable, never its value.
import { z } from "zod";

const Env = z.object({
  // "123456789:AA…" from @BotFather. Never log it.
  TELEGRAM_BOT_TOKEN: z
    .string()
    .regex(/^\d+:[A-Za-z0-9_-]{30,}$/, { message: "doesn't look like a BotFather token (digits:letters)" }),
  NEXT_PUBLIC_WEB_URL: z.url(),
});

export interface BotConfig {
  /** Never log this. */
  token: string;
  webUrl: string;
}

export function parseBotConfig(env: Record<string, string | undefined>): BotConfig {
  const r = Env.safeParse(env);
  if (!r.success) {
    const problems = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid bot config: ${problems}`);
  }
  return { token: r.data.TELEGRAM_BOT_TOKEN, webUrl: r.data.NEXT_PUBLIC_WEB_URL };
}

/** Remove the bot token from any text before it is logged (e.g. a URL inside an error). */
export function redact(text: string, token: string): string {
  if (!token) return text;
  const id = token.split(":")[0] ?? "";
  return text.split(token).join("<bot-token>").split(token.slice(id.length + 1)).join("<bot-token>");
}
