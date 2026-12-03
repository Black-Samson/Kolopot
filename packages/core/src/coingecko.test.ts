import { describe, expect, it, vi } from "vitest";
import { CoinGeckoError, createCoinGeckoClient } from "./coingecko";

const KEY = "test-secret-key";

function setup(responses: Array<Response | Error>, extra: { maxPerMinute?: number } = {}) {
  const calls: Array<{ url: string; headers: Record<string, string> }> = [];
  const fetchImpl = vi.fn(async (url: URL | string, init?: RequestInit) => {
    calls.push({ url: String(url), headers: init?.headers as Record<string, string> });
    const r = responses.shift();
    if (!r) throw new Error("no more responses");
    if (r instanceof Error) throw r;
    return r;
  });
  const sleeps: number[] = [];
  let clock = 0;
  const client = createCoinGeckoClient({
    baseUrl: "https://pro-api.coingecko.com/api/v3/",
    apiKeyHeader: "x-cg-pro-api-key",
    apiKey: KEY,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    now: () => clock,
    ...extra,
  });
  return { client, calls, sleeps };
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

describe("CoinGecko client", () => {
  it("builds the URL, sends the key only as a header", async () => {
    const { client, calls } = setup([json({ ok: 1 })]);
    await expect(client.get("/simple/price", { ids: "usd-coin", x: true })).resolves.toEqual({ ok: 1 });
    expect(calls[0]!.url).toBe("https://pro-api.coingecko.com/api/v3/simple/price?ids=usd-coin&x=true");
    expect(calls[0]!.url).not.toContain(KEY);
    expect(calls[0]!.headers["x-cg-pro-api-key"]).toBe(KEY);
  });

  it("omits the key header when no key is configured", async () => {
    const calls: Array<Record<string, string>> = [];
    const client = createCoinGeckoClient({
      baseUrl: "https://api.coingecko.com/api/v3",
      apiKeyHeader: "x-cg-demo-api-key",
      fetchImpl: (async (_u: unknown, init?: RequestInit) => {
        calls.push(init?.headers as Record<string, string>);
        return json({});
      }) as unknown as typeof fetch,
    });
    await client.get("/ping");
    expect(Object.keys(calls[0]!)).toEqual(["accept"]);
  });

  it("retries 429 and 5xx with backoff, honouring Retry-After", async () => {
    const { client, calls, sleeps } = setup([
      json({}, 429, { "retry-after": "2" }),
      json({}, 503),
      json({ ok: 2 }),
    ]);
    await expect(client.get("/x")).resolves.toEqual({ ok: 2 });
    expect(calls).toHaveLength(3);
    expect(sleeps).toContain(2000);
    expect(sleeps.filter((s) => s >= 500).length).toBeGreaterThanOrEqual(2);
  });

  it("retries network errors, then gives up with a clean error", async () => {
    const { client, calls } = setup([new Error("boom"), new Error("boom"), new Error("boom"), new Error("boom")]);
    const err = await client.get("/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CoinGeckoError);
    expect(calls).toHaveLength(4);
  });

  it("does not retry other 4xx, and the error never contains the key", async () => {
    const { client, calls } = setup([json({ error: "bad" }, 401)]);
    const err = (await client.get("/x").catch((e: unknown) => e)) as CoinGeckoError;
    expect(err.status).toBe(401);
    expect(calls).toHaveLength(1);
    expect(`${err.message} ${err.stack}`).not.toContain(KEY);
  });

  it("rate-limits within a rolling minute", async () => {
    const { client, sleeps } = setup([json({}), json({}), json({})], { maxPerMinute: 2 });
    await client.get("/a");
    await client.get("/b");
    expect(sleeps).toEqual([]);
    await client.get("/c");
    expect(sleeps.length).toBe(1);
    expect(sleeps[0]).toBeGreaterThan(59_000);
  });
});
