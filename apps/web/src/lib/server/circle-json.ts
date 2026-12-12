import "server-only";
import { COINGECKO_ATTRIBUTION, getConfig, getLiveRates, getUsdcFiatRates, type CircleView, type DisplayCurrency } from "@kolopot/core";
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
