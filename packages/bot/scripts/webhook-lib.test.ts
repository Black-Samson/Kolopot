import type { Api } from "grammy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PRODUCTION_WEBHOOK_URL, refuseProductionBot, setWebhook } from "./webhook-lib";

// A fake Telegram API: never talks to Telegram.
function fakeApi(username: string) {
  return {
    getMe: vi.fn(async () => ({ id: 1, is_bot: true, first_name: "x", username })),
    setWebhook: vi.fn(async () => true),
    deleteWebhook: vi.fn(async () => true),
    setMyCommands: vi.fn(async () => true),
  };
}
const asApi = (f: ReturnType<typeof fakeApi>) => f as unknown as Api;

beforeEach(() => vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "test_secret_0123456789abcdef"));
afterEach(() => vi.unstubAllEnvs());

describe("production bot guard", () => {
  it("refuses dev-only scripts for the production bot, whatever the case of its name", async () => {
    await expect(refuseProductionBot(asApi(fakeApi("kolopot_BOT")))).rejects.toThrow(/production bot/);
    await expect(refuseProductionBot(asApi(fakeApi("kolopot_dev_bot")))).resolves.toBeUndefined();
  });

  it("never points the production bot anywhere but the production URL", async () => {
    const api = fakeApi("Kolopot_bot");
    await expect(setWebhook(asApi(api), "https://abc.trycloudflare.com")).rejects.toThrow(/can only be/);
    await expect(setWebhook(asApi(api), "https://kolopot.vercel.app/")).resolves.toBe(PRODUCTION_WEBHOOK_URL);
    expect(api.setWebhook).toHaveBeenCalledTimes(1);
    // Re-setting production keeps updates that queued while it was down.
    expect(api.setWebhook).toHaveBeenCalledWith(PRODUCTION_WEBHOOK_URL, expect.objectContaining({ drop_pending_updates: false }));
  });

  it("lets a dev bot use any https URL and drops its stale updates", async () => {
    const api = fakeApi("kolopot_dev_bot");
    await setWebhook(asApi(api), "https://abc.trycloudflare.com");
    expect(api.setWebhook).toHaveBeenCalledWith(
      "https://abc.trycloudflare.com/api/telegram",
      expect.objectContaining({ drop_pending_updates: true }),
    );
  });
});
