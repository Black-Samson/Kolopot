import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";

const base = {
  NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: "GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz",
  NEXT_PUBLIC_USDC_MINT: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
};

const SECRET = "sb_secret_testOnlyNotARealKey123";
const LEGACY_JWT = "eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.c2lnbmF0dXJl";

describe("parseConfig", () => {
  it("applies defaults and treats .env.example placeholders as unset", () => {
    const c = parseConfig({
      ...base,
      COINGECKO_API_KEY: "your_coingecko_key_here",
      SUPABASE_URL: "https://your-project.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: "your_service_role_key_here",
    });
    expect(c.solana.rpcUrl).toBe("https://api.devnet.solana.com");
    // No key: falls back to the public endpoint automatically (judges can run it keyless).
    expect(c.coingecko.plan).toBe("public");
    expect(c.coingecko.baseUrl).toBe("https://api.coingecko.com/api/v3");
    expect(c.coingecko.apiKey).toBeUndefined();
    expect(c.supabase).toBeNull();
  });

  it("uses the Pro endpoint and header when a key is set", () => {
    const c = parseConfig({ ...base, COINGECKO_API_KEY: "CG-realLookingKey" });
    expect(c.coingecko.plan).toBe("pro");
    expect(c.coingecko.baseUrl).toBe("https://pro-api.coingecko.com/api/v3");
    expect(c.coingecko.apiKeyHeader).toBe("x-cg-pro-api-key");
    const demo = parseConfig({
      ...base,
      COINGECKO_API_KEY: "CG-demo",
      COINGECKO_BASE_URL: "https://api.coingecko.com/api/v3",
      COINGECKO_API_KEY_HEADER: "x-cg-demo-api-key",
    });
    expect(demo.coingecko.plan).toBe("demo");
    expect(demo.coingecko.apiKeyHeader).toBe("x-cg-demo-api-key");
  });

  it("enables Supabase only when both URL and key are set", () => {
    const c = parseConfig({
      ...base,
      SUPABASE_URL: "https://abc.supabase.co",
      SUPABASE_SERVICE_ROLE_KEY: SECRET,
    });
    expect(c.supabase).toEqual({ url: "https://abc.supabase.co", serviceRoleKey: SECRET });
    expect(parseConfig({ ...base, SUPABASE_URL: "https://abc.supabase.co" }).supabase).toBeNull();
  });

  it("rejects a bad program id without echoing secrets", () => {
    const run = () =>
      parseConfig({ ...base, NEXT_PUBLIC_KOLOPOT_PROGRAM_ID: "REPLACE_AFTER_DEPLOY", COINGECKO_API_KEY: "SECRET123" });
    expect(run).toThrow(/NEXT_PUBLIC_KOLOPOT_PROGRAM_ID/);
    expect(run).not.toThrow(/SECRET123/);
  });

  it("accepts new sb_secret_ keys and legacy service_role JWTs, under either variable name", () => {
    const url = "https://abc.supabase.co/";
    expect(parseConfig({ ...base, SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: LEGACY_JWT }).supabase).toEqual({
      url: "https://abc.supabase.co",
      serviceRoleKey: LEGACY_JWT,
    });
    expect(parseConfig({ ...base, SUPABASE_URL: url, SUPABASE_SECRET_KEY: SECRET }).supabase?.serviceRoleKey).toBe(
      SECRET,
    );
  });

  it("refuses a publishable key without echoing it", () => {
    const run = () =>
      parseConfig({ ...base, SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_XYZ789" });
    expect(run).toThrow(/SUPABASE_SERVICE_ROLE_KEY: is a publishable key/);
    expect(run).not.toThrow(/XYZ789/);
  });

  it("refuses a value that isn't a Supabase server key", () => {
    expect(() =>
      parseConfig({ ...base, SUPABASE_URL: "https://abc.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k" }),
    ).toThrow(/must be a Supabase secret key/);
  });
});

describe("parseConfig: cluster, test mint and faucet", () => {
  it("reads them when set", () => {
    const c = parseConfig({
      ...base,
      NEXT_PUBLIC_SOLANA_CLUSTER: "devnet",
      NEXT_PUBLIC_TEST_USDC_MINT: "G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt",
      FAUCET_SECRET_KEY: "x".repeat(64),
    });
    expect(c.solana.cluster).toBe("devnet");
    expect(c.solana.testUsdcMint?.toBase58()).toBe("G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt");
    expect(c.faucet).not.toBeNull();
  });

  it("leaves them off when unset or placeholders", () => {
    const c = parseConfig({ ...base, FAUCET_SECRET_KEY: "your_faucet_secret_key_here" });
    expect(c.solana.cluster).toBeNull();
    expect(c.solana.testUsdcMint).toBeNull();
    expect(c.faucet).toBeNull();
  });

  it("rejects an unknown cluster", () => {
    expect(() => parseConfig({ ...base, NEXT_PUBLIC_SOLANA_CLUSTER: "mainnet" })).toThrow(/NEXT_PUBLIC_SOLANA_CLUSTER/);
  });
});
