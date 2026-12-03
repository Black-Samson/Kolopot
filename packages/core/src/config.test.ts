import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";

const base = {
  NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: "GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz",
  NEXT_PUBLIC_USDC_MINT: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
};

describe("parseConfig", () => {
  it("applies defaults and treats .env.example placeholders as unset", () => {
    const c = parseConfig({
      ...base,
      COINGECKO_API_KEY: "your_coingecko_key_here",
      SUPABASE_URL: "https://your-project.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "your_service_role_key_here",
    });
    expect(c.solana.rpcUrl).toBe("https://api.devnet.solana.com");
    expect(c.coingecko.baseUrl).toBe("https://pro-api.coingecko.com/api/v3");
    expect(c.coingecko.apiKeyHeader).toBe("x-cg-pro-api-key");
    expect(c.coingecko.apiKey).toBeUndefined();
    expect(c.supabase).toBeNull();
  });

  it("enables Supabase only when both URL and key are set", () => {
    const c = parseConfig({
      ...base,
      SUPABASE_URL: "https://abc.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "k",
    });
    expect(c.supabase).toEqual({ url: "https://abc.supabase.co", serviceRoleKey: "k" });
    expect(parseConfig({ ...base, SUPABASE_URL: "https://abc.supabase.co" }).supabase).toBeNull();
  });

  it("rejects a bad program id without echoing secrets", () => {
    const run = () =>
      parseConfig({ ...base, NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: "REPLACE_AFTER_DEPLOY", COINGECKO_API_KEY: "SECRET123" });
    expect(run).toThrow(/NEXT_PUBLIC_KOLOPOT_PROGRAM_ID/);
    expect(run).not.toThrow(/SECRET123/);
  });
});
