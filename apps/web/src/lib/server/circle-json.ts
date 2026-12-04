import "server-only";
import { COINGECKO_ATTRIBUTION, getConfig, getLiveRates, type CircleView } from "@kolopot/core";
import { log } from "./telegram";

/** ₦ per USDC from CoinGecko, or null (then the UI says it's unavailable). */
export async function ngnRate(): Promise<{ ngnPerUsdc: number; asOf: string; attribution: typeof COINGECKO_ATTRIBUTION } | null> {
  try {
    const r = await getLiveRates();
    return { ngnPerUsdc: r.usdc.ngn, asOf: r.usdc.lastUpdatedAt.toISOString(), attribution: COINGECKO_ATTRIBUTION };
  } catch (e) {
    log(`CoinGecko rate unavailable: ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

/** Is this circle on a test mint rather than real USDC? */
export const isTestToken = (c: CircleView) => c.mint !== getConfig().solana.usdcMint.toBase58();
