// Exchange rates. Official-side rates come from CoinGecko only; P2P rates come only from
// the manually entered p2p_rates table. Nothing here invents or interpolates a value:
// if data is missing, functions throw or return null so the UI can say it's unavailable.
import { z } from "zod";
import { cached, getSupabase, hashPayload, type CachedOptions } from "./cache";
import { COINGECKO_ATTRIBUTION, getCoinGeckoClient, type CoinGeckoClient } from "./coingecko";

export const LIVE_RATES_TTL_MS = 60_000;
export const HISTORY_TTL_MS = 24 * 60 * 60 * 1000;

export interface RateMeta {
  source: "CoinGecko";
  /** When we fetched it from CoinGecko (may be earlier than now: cached). */
  fetchedAt: Date;
  attribution: typeof COINGECKO_ATTRIBUTION;
  /** Fingerprint of the CoinGecko response this came from (see hashPayload). */
  responseHash: string;
}

export interface AssetRate {
  ngn: number;
  usd: number;
  /** CoinGecko's own last-updated time for this price. */
  lastUpdatedAt: Date;
}

export interface LiveRates extends RateMeta {
  usdc: AssetRate;
  sol: AssetRate;
}

export interface HistoryPoint {
  /** UTC calendar day, "YYYY-MM-DD". */
  date: string;
  timestamp: Date;
  ngnPerUsdc: number;
}

export interface UsdcNgnHistory extends RateMeta {
  points: HistoryPoint[];
  /** What was asked for, so the UI can label the window. */
  window: { days: number | "max" } | { from: Date; to: Date };
  endpoint: { path: string; params: Record<string, string | number | boolean> };
}

export type HistoryQuery = { days: number | "max" } | { from: Date; to: Date };

export interface RatesDeps {
  client?: CoinGeckoClient;
  cache?: CachedOptions;
}

const meta = (fetchedAt: Date, payload: unknown): RateMeta => ({
  source: "CoinGecko",
  fetchedAt,
  attribution: COINGECKO_ATTRIBUTION,
  responseHash: hashPayload(payload),
});

// ---------- live ----------

const PriceEntry = z.object({
  ngn: z.number().positive(),
  usd: z.number().positive(),
  last_updated_at: z.number().int().positive(),
});
const SimplePrice = z.object({ "usd-coin": PriceEntry, solana: PriceEntry });
type SimplePrice = z.infer<typeof SimplePrice>;

const toAsset = (e: SimplePrice["solana"]): AssetRate => ({
  ngn: e.ngn,
  usd: e.usd,
  lastUpdatedAt: new Date(e.last_updated_at * 1000),
});

/** USDC and SOL in NGN and USD, via /simple/price. Cached 60 s. */
export async function getLiveRates(deps: RatesDeps = {}): Promise<LiveRates> {
  const client = deps.client ?? getCoinGeckoClient();
  const entry = await cached(
    "simple_price:usd-coin,solana:ngn,usd",
    LIVE_RATES_TTL_MS,
    async () => {
      const raw = await client.get<unknown>("/simple/price", {
        ids: "usd-coin,solana",
        vs_currencies: "ngn,usd",
        include_last_updated_at: true,
      });
      const parsed = SimplePrice.safeParse(raw);
      if (!parsed.success) throw new Error("CoinGecko live rates were missing or malformed");
      return parsed.data;
    },
    deps.cache,
  );
  return { ...meta(entry.fetchedAt, entry.payload), usdc: toAsset(entry.payload["usd-coin"]), sol: toAsset(entry.payload.solana) };
}

// ---------- display currencies ----------

/**
 * Currencies the app can show amounts in. Checked against CoinGecko's
 * /simple/supported_vs_currencies on 11 Dec 2026: NGN, ZAR, USD, GBP and EUR are supported;
 * GHS and KES are NOT (so we don't offer them rather than invent a rate).
 */
export const DISPLAY_CURRENCIES = ["ngn", "zar", "usd", "gbp", "eur"] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

export interface UsdcFiatRates extends RateMeta {
  /** 1 USDC in each display currency. */
  perUsdc: Record<DisplayCurrency, number>;
  lastUpdatedAt: Date;
  endpoint: { path: string; params: Record<string, string | boolean> };
}

const FIAT_PARAMS = { ids: "usd-coin", vs_currencies: DISPLAY_CURRENCIES.join(","), include_last_updated_at: true } as const;
const FiatPrice = z.object({
  "usd-coin": z.object({
    ngn: z.number().positive(),
    zar: z.number().positive(),
    usd: z.number().positive(),
    gbp: z.number().positive(),
    eur: z.number().positive(),
    last_updated_at: z.number().int().positive(),
  }),
});

/** 1 USDC in NGN, ZAR, USD, GBP and EUR via /simple/price. Cached 60 s. */
export async function getUsdcFiatRates(deps: RatesDeps = {}): Promise<UsdcFiatRates> {
  const client = deps.client ?? getCoinGeckoClient();
  const entry = await cached(
    `simple_price:usd-coin:${FIAT_PARAMS.vs_currencies}`,
    LIVE_RATES_TTL_MS,
    async () => {
      const parsed = FiatPrice.safeParse(await client.get<unknown>("/simple/price", { ...FIAT_PARAMS }));
      if (!parsed.success) throw new Error("CoinGecko display-currency rates were missing or malformed");
      return parsed.data;
    },
    deps.cache,
  );
  const u = entry.payload["usd-coin"];
  return {
    ...meta(entry.fetchedAt, entry.payload),
    perUsdc: { ngn: u.ngn, zar: u.zar, usd: u.usd, gbp: u.gbp, eur: u.eur },
    lastUpdatedAt: new Date(u.last_updated_at * 1000),
    endpoint: { path: "/simple/price", params: { ...FIAT_PARAMS } },
  };
}

// ---------- history ----------

const MarketChart = z.object({
  prices: z.array(z.tuple([z.number(), z.number().nullable()])),
});

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const unix = (d: Date) => Math.floor(d.getTime() / 1000);

/** Pure: CoinGecko [ms, price] pairs → points. Drops null/non-positive prices rather than guessing. */
export function toHistoryPoints(prices: Array<[number, number | null]>): HistoryPoint[] {
  return prices
    .filter((p): p is [number, number] => typeof p[1] === "number" && p[1] > 0)
    .sort((a, b) => a[0] - b[0])
    .map(([ms, price]) => ({ date: utcDay(ms), timestamp: new Date(ms), ngnPerUsdc: price }));
}

function validate(q: HistoryQuery): void {
  if ("days" in q) {
    if (q.days !== "max" && !(Number.isInteger(q.days) && q.days > 0)) {
      throw new Error("days must be a positive whole number or 'max'");
    }
  } else if (!(q.from.getTime() < q.to.getTime())) {
    throw new Error("from must be before to");
  }
}

/**
 * ₦ per USDC over time. { days } uses /coins/usd-coin/market_chart (daily points);
 * { from, to } uses /market_chart/range (CoinGecko picks the granularity: daily above 90 days).
 * Cached 24 h.
 */
export async function getUsdcNgnHistory(q: HistoryQuery, deps: RatesDeps = {}): Promise<UsdcNgnHistory> {
  validate(q);
  const client = deps.client ?? getCoinGeckoClient();

  // Range keys are rounded to the UTC day so "from X to now" hits the cache all day.
  const key =
    "days" in q
      ? `usdc_ngn_history:days=${q.days}`
      : `usdc_ngn_history:range=${utcDay(q.from.getTime())}..${utcDay(q.to.getTime())}`;

  const entry = await cached(
    key,
    HISTORY_TTL_MS,
    async () => {
      const raw =
        "days" in q
          ? await client.get<unknown>("/coins/usd-coin/market_chart", {
              vs_currency: "ngn",
              days: q.days,
              interval: "daily",
            })
          : await client.get<unknown>("/coins/usd-coin/market_chart/range", {
              vs_currency: "ngn",
              from: unix(q.from),
              to: unix(q.to),
            });
      const parsed = MarketChart.safeParse(raw);
      if (!parsed.success) throw new Error("CoinGecko history was missing or malformed");
      return parsed.data.prices;
    },
    deps.cache,
  );

  const endpoint: UsdcNgnHistory["endpoint"] =
    "days" in q
      ? { path: "/coins/usd-coin/market_chart", params: { vs_currency: "ngn", days: q.days, interval: "daily" } }
      : { path: "/coins/usd-coin/market_chart/range", params: { vs_currency: "ngn", from: unix(q.from), to: unix(q.to) } };
  return { ...meta(entry.fetchedAt, entry.payload), points: toHistoryPoints(entry.payload), window: q, endpoint };
}

// ---------- P2P (manual only) ----------

export interface P2pRate {
  /** Where the person who entered it saw it, e.g. "Bybit P2P", "a Lagos BDC". Always display it. */
  source: string;
  /** ₦ per USDC (or USDT, as entered); null if only one side was recorded. */
  buy: number | null;
  sell: number | null;
  observedAt: Date;
  kind: "p2p-manual";
}

const P2pRow = z.object({
  source: z.string().min(1),
  buy: z.union([z.number(), z.string()]).nullable(),
  sell: z.union([z.number(), z.string()]).nullable(),
  observed_at: z.string(),
});

const num = (v: number | string | null) => {
  if (v === null) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Latest manually entered P2P rate from p2p_rates, or null if there is none (or Supabase
 * isn't configured). Never fetched from any API, never estimated.
 */
export async function getLatestP2pRate(): Promise<P2pRate | null> {
  const db = getSupabase();
  if (!db) return null;
  const { data, error } = await db
    .from("p2p_rates")
    .select("source, buy, sell, observed_at")
    .order("observed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.warn(`[kolopot] p2p_rates read failed: ${error.message}`);
    return null;
  }
  if (!data) return null;
  const row = P2pRow.safeParse(data);
  if (!row.success) return null;
  const buy = num(row.data.buy);
  const sell = num(row.data.sell);
  if (buy === null && sell === null) return null;
  return { source: row.data.source, buy, sell, observedAt: new Date(row.data.observed_at), kind: "p2p-manual" };
}

// ---------- cNGN peg ----------

export interface CngnPeg extends RateMeta {
  /** 1 cNGN in naira (₦1 if perfectly on peg). */
  ngnPerCngn: number;
  usdPerCngn: number;
  lastUpdatedAt: Date;
  /** (price − 1) × 100: negative = below ₦1. */
  deviationPct: number;
  endpoint: { path: string; params: Record<string, string | boolean> };
}

const CNGN_PARAMS = { ids: "compliant-naira", vs_currencies: "ngn,usd", include_last_updated_at: true } as const;
const CngnPrice = z.object({
  "compliant-naira": z.object({ ngn: z.number().positive(), usd: z.number().positive(), last_updated_at: z.number().int().positive() }),
});

/** cNGN's market price (CoinGecko coin id `compliant-naira`). Cached 60 s. Throws if missing. */
export async function getCngnPeg(deps: RatesDeps = {}): Promise<CngnPeg> {
  const client = deps.client ?? getCoinGeckoClient();
  const entry = await cached(
    "simple_price:compliant-naira:ngn,usd",
    LIVE_RATES_TTL_MS,
    async () => {
      const parsed = CngnPrice.safeParse(await client.get<unknown>("/simple/price", { ...CNGN_PARAMS }));
      if (!parsed.success) throw new Error("CoinGecko cNGN price was missing or malformed");
      return parsed.data;
    },
    deps.cache,
  );
  const c = entry.payload["compliant-naira"];
  return {
    ...meta(entry.fetchedAt, entry.payload),
    ngnPerCngn: c.ngn,
    usdPerCngn: c.usd,
    lastUpdatedAt: new Date(c.last_updated_at * 1000),
    deviationPct: (c.ngn - 1) * 100,
    endpoint: { path: "/simple/price", params: { ...CNGN_PARAMS } },
  };
}
