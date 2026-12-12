import "server-only";
import {
  COINGECKO_ATTRIBUTION,
  getCngnPeg,
  getConfig,
  getLiveRates,
  getUsdcFiatRates,
  tokenForMint,
  type CircleView,
  type DisplayCurrency,
} from "@kolopot/core";
import { log } from "./telegram";

export interface RatePayload {
  ngnPerUsdc: number;
  /** 1 USDC in each display currency we could get (NGN always present). */
  perUsdc: Partial<Record<DisplayCurrency, number>>;
  asOf: string;
  attribution: typeof COINGECKO_ATTRIBUTION;
  /** Which CoinGecko call this came from and when we fetched it. */
  source: { endpoint: string; params: Record<string, string | boolean>; fetchedAt: string };
}

/**
 * 1 USDC in ₦ (and ZAR, USD, GBP, EUR) from CoinGecko, or null (then the UI says it's
 * unavailable). Falls back to the ₦-only call if the multi-currency one fails.
 */
export async function ngnRate(): Promise<RatePayload | null> {
  try {
    const r = await getUsdcFiatRates();
    return {
      ngnPerUsdc: r.perUsdc.ngn,
      perUsdc: r.perUsdc,
      asOf: r.lastUpdatedAt.toISOString(),
      attribution: COINGECKO_ATTRIBUTION,
      source: { endpoint: r.endpoint.path, params: r.endpoint.params, fetchedAt: r.fetchedAt.toISOString() },
    };
  } catch (e) {
    log(`CoinGecko display rates unavailable, trying ₦ only: ${e instanceof Error ? e.message : String(e)}`);
  }
  try {
    const r = await getLiveRates();
    return {
      ngnPerUsdc: r.usdc.ngn,
      perUsdc: { ngn: r.usdc.ngn },
      asOf: r.usdc.lastUpdatedAt.toISOString(),
      attribution: COINGECKO_ATTRIBUTION,
      source: {
        endpoint: "/simple/price",
        params: { ids: "usd-coin,solana", vs_currencies: "ngn,usd", include_last_updated_at: true },
        fetchedAt: r.fetchedAt.toISOString(),
      },
    };
  } catch (e) {
    log(`CoinGecko rate unavailable: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** Is this circle on a test mint rather than real USDC? */
export const isTestToken = (c: CircleView) => c.mint !== getConfig().solana.usdcMint.toBase58();

export interface TokenPayload {
  kind: "usdc" | "cngn";
  label: string;
  test: boolean;
}

/** What the circle saves in. Unknown mints show as USDC-shaped "tokens" but flagged as test. */
export function circleToken(c: CircleView): TokenPayload {
  const t = tokenForMint(c.mint);
  return t ? { kind: t.kind, label: t.label, test: t.test } : { kind: "usdc", label: "test token", test: true };
}

export interface PegPayload {
  ngnPerCngn: number;
  usdPerCngn: number;
  deviationPct: number;
  asOf: string;
  attribution: typeof COINGECKO_ATTRIBUTION;
  source: { endpoint: string; params: Record<string, string | boolean>; fetchedAt: string };
}

/** cNGN's market price vs ₦1 from CoinGecko, or null (then the UI says it's unavailable). */
export async function cngnPeg(): Promise<PegPayload | null> {
  try {
    const p = await getCngnPeg();
    return {
      ngnPerCngn: p.ngnPerCngn,
      usdPerCngn: p.usdPerCngn,
      deviationPct: p.deviationPct,
      asOf: p.lastUpdatedAt.toISOString(),
      attribution: COINGECKO_ATTRIBUTION,
      source: { endpoint: p.endpoint.path, params: p.endpoint.params, fetchedAt: p.fetchedAt.toISOString() },
    };
  } catch (e) {
    log(`CoinGecko cNGN price unavailable: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}
