import { describe, expect, it } from "vitest";
import { parseBotConfig, redact } from "./config";

// Obviously fake token in the BotFather shape.
const FAKE = "123456:" + "A".repeat(35);

describe("parseBotConfig", () => {
  it("accepts a token-shaped value and a URL", () => {
    expect(parseBotConfig({ TELEGRAM_BOT_TOKEN: FAKE, NEXT_PUBLIC_WEB_URL: "http://localhost:3000" }).webUrl).toBe(
      "http://localhost:3000",
    );
  });
  it("rejects the placeholder without echoing it", () => {
    let message = "";
    try {
      parseBotConfig({ TELEGRAM_BOT_TOKEN: "your_bot_token_here", NEXT_PUBLIC_WEB_URL: "http://localhost:3000" });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("TELEGRAM_BOT_TOKEN");
    expect(message).not.toContain("your_bot_token_here");
  });
});

describe("redact", () => {
  it("removes the token and its secret half from text", () => {
    const text = `https://api.telegram.org/bot${FAKE}/getMe failed; secret ${FAKE.split(":")[1]}`;
    const out = redact(text, FAKE);
    expect(out).not.toContain("A".repeat(35));
    expect(out).toContain("<bot-token>");
  });
});
