import { describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "./cache";
import type { CoinGeckoClient } from "./coingecko";
import { getCngnPeg, getLiveRates, getUsdcFiatRates, getUsdcNgnHistory, toHistoryPoints } from "./rates";

const fakeClient = (body: unknown) => {
  const get = vi.fn(async () => body);
  return { client: { get } as unknown as CoinGeckoClient, get };
};
const cache = () => ({ memoryStore: createMemoryStore(), persistentStore: null });

describe("getLiveRates", () => {
  it("parses /simple/price and attaches source, time and attribution", async () => {
    const { client, get } = fakeClient({
      "usd-coin": { ngn: 1357.1, usd: 1.0, last_updated_at: 1_764_720_000 },
      solana: { ngn: 190_000, usd: 140, last_updated_at: 1_764_720_010 },
    });
    const r = await getLiveRates({ client, cache: cache() });
    expect(get).toHaveBeenCalledWith("/simple/price", {
      ids: "usd-coin,solana",
      vs_currencies: "ngn,usd",
      include_last_updated_at: true,
    });
    expect(r.usdc.ngn).toBe(1357.1);
    expect(r.sol.usd).toBe(140);
    expect(r.usdc.lastUpdatedAt.getTime()).toBe(1_764_720_000_000);
    expect(r.source).toBe("CoinGecko");
    expect(r.attribution.url).toBe("https://www.coingecko.com");
    expect(r.fetchedAt).toBeInstanceOf(Date);
  });

  it("throws instead of inventing a value when NGN is missing", async () => {
    const { client } = fakeClient({ "usd-coin": { usd: 1, last_updated_at: 1 }, solana: { usd: 1, last_updated_at: 1 } });
    await expect(getLiveRates({ client, cache: cache() })).rejects.toThrow(/missing or malformed/);
  });
});

describe("getUsdcFiatRates", () => {
  it("asks for the supported display currencies and keeps the endpoint for attribution", async () => {
    const { client, get } = fakeClient({
      "usd-coin": { ngn: 1368.16, zar: 17.4, usd: 1, gbp: 0.75, eur: 0.86, last_updated_at: 1_765_500_000 },
    });
    const r = await getUsdcFiatRates({ client, cache: cache() });
    expect(get).toHaveBeenCalledWith("/simple/price", { ids: "usd-coin", vs_currencies: "ngn,zar,usd,gbp,eur", include_last_updated_at: true });
    expect(r.perUsdc).toEqual({ ngn: 1368.16, zar: 17.4, usd: 1, gbp: 0.75, eur: 0.86 });
    expect(r.endpoint.path).toBe("/simple/price");
  });

  it("throws rather than guess when a currency is missing", async () => {
    const { client } = fakeClient({ "usd-coin": { ngn: 1, usd: 1, last_updated_at: 1 } });
    await expect(getUsdcFiatRates({ client, cache: cache() })).rejects.toThrow(/missing or malformed/);
  });
});

describe("getUsdcNgnHistory", () => {
  const prices = [
    [1_764_720_000_000, 1447.92],
    [1_764_806_400_000, null],
    [1_764_633_600_000, 1450],
  ];

  it("uses market_chart for days, sorted points, nulls dropped", async () => {
    const { client, get } = fakeClient({ prices });
    const h = await getUsdcNgnHistory({ days: 365 }, { client, cache: cache() });
    expect(get).toHaveBeenCalledWith("/coins/usd-coin/market_chart", { vs_currency: "ngn", days: 365, interval: "daily" });
    expect(h.points.map((p) => p.ngnPerUsdc)).toEqual([1450, 1447.92]);
    expect(h.points[1]!.date).toBe("2025-12-03");
    expect(h.source).toBe("CoinGecko");
  });

  it("uses market_chart/range with unix seconds", async () => {
    const { client, get } = fakeClient({ prices });
    await getUsdcNgnHistory(
      { from: new Date("2023-01-01T00:00:00Z"), to: new Date("2026-12-03T00:00:00Z") },
      { client, cache: cache() },
    );
    expect(get).toHaveBeenCalledWith("/coins/usd-coin/market_chart/range", {
      vs_currency: "ngn",
      from: 1_672_531_200,
      to: 1_796_256_000,
    });
  });

  it("caches for the day", async () => {
    const { client, get } = fakeClient({ prices });
    const c = cache();
    await getUsdcNgnHistory({ days: "max" }, { client, cache: c });
    await getUsdcNgnHistory({ days: "max" }, { client, cache: c });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("rejects bad windows", async () => {
    const { client } = fakeClient({ prices });
    await expect(getUsdcNgnHistory({ days: 0 }, { client, cache: cache() })).rejects.toThrow();
    await expect(
      getUsdcNgnHistory({ from: new Date(2), to: new Date(1) }, { client, cache: cache() }),
    ).rejects.toThrow();
  });
});

describe("toHistoryPoints", () => {
  it("drops non-positive prices", () => {
    expect(toHistoryPoints([[0, 0], [1, -5], [2, 3]]).map((p) => p.ngnPerUsdc)).toEqual([3]);
  });
});

describe("getCngnPeg", () => {
  it("reports cNGN's ₦ price and how far it is from ₦1", async () => {
    const { client, get } = fakeClient({ "compliant-naira": { ngn: 0.912486, usd: 0.00066684, last_updated_at: 1_797_037_434 } });
    const r = await getCngnPeg({ client, cache: cache() });
    expect(get).toHaveBeenCalledWith("/simple/price", { ids: "compliant-naira", vs_currencies: "ngn,usd", include_last_updated_at: true });
    expect(r.ngnPerCngn).toBe(0.912486);
    expect(r.deviationPct).toBeCloseTo(-8.7514, 3);
  });

  it("throws rather than assume the peg when data is missing", async () => {
    const { client } = fakeClient({});
    await expect(getCngnPeg({ client, cache: cache() })).rejects.toThrow(/missing or malformed/);
  });
});
