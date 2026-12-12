import "server-only";
import {
  getCngnPeg,
  getCngnSolanaPools,
  getConfig,
  getSolanaTokenPrices,
  getUsdcFiatRates,
  getUsdcNgnHistory,
  OnchainNeedsKey,
} from "@kolopot/core";
import { log } from "./telegram";

// "Where this data comes from": every CoinGecko call the app makes, with its parameters, when
// we fetched it (we cache), and a short hash of the response. Reads the same cached values the
// pages use, so opening the drawer costs no extra CoinGecko calls when the cache is warm.

export interface SourceRow {
  id: string;
  /** What it powers, in plain words. */
  label: string;
  endpoint: string;
  params: Record<string, string | number | boolean>;
  network?: "solana (mainnet)";
  status: "ok" | "unavailable" | "needs_key";
  fetchedAt: string | null;
  responseHash: string | null;
}

async function row(
  id: string,
  label: string,
  endpoint: string,
  params: Record<string, string | number | boolean>,
  load: () => Promise<{ fetchedAt: Date; responseHash: string }>,
  network?: SourceRow["network"],
): Promise<SourceRow> {
  try {
    const r = await load();
    return {
      id,
      label,
      endpoint,
      params,
      network,
      status: "ok",
      fetchedAt: r.fetchedAt.toISOString(),
      responseHash: r.responseHash,
    };
  } catch (e) {
    if (e instanceof OnchainNeedsKey)
      return {
        id,
        label,
        endpoint,
        params,
        network,
        status: "needs_key",
        fetchedAt: null,
        responseHash: null,
      };
    log(`source ${id}: ${e instanceof Error ? e.message : String(e)}`);
    return {
      id,
      label,
      endpoint,
      params,
      network,
      status: "unavailable",
      fetchedAt: null,
      responseHash: null,
    };
  }
}

export async function dataSources(): Promise<{
  plan: "pro" | "demo" | "public";
  baseUrl: string;
  rows: SourceRow[];
}> {
  const { plan, baseUrl } = getConfig().coingecko;
  const rows = await Promise.all([
    row(
      "fiat",
      "1 USDC in ₦, R, $, £, € (every amount you see)",
      "/simple/price",
      {
        ids: "usd-coin",
        vs_currencies: "ngn,zar,usd,gbp,eur",
        include_last_updated_at: true,
      },
      getUsdcFiatRates,
    ),
    row(
      "history",
      "₦ per USDC over the last year (value card chart)",
      "/coins/usd-coin/market_chart",
      { vs_currency: "ngn", days: 365, interval: "daily" },
      () => getUsdcNgnHistory({ days: 365 }),
    ),
    row(
      "peg",
      "cNGN price vs ₦1 (peg check)",
      "/simple/price",
      {
        ids: "compliant-naira",
        vs_currencies: "ngn,usd",
        include_last_updated_at: true,
      },
      getCngnPeg,
    ),
    row(
      "onchain-price",
      "USDC and cNGN DEX prices on Solana",
      "/onchain/simple/networks/solana/token_price/{USDC},{cNGN}",
      { include_24hr_vol: true, include_total_reserve_in_usd: true },
      getSolanaTokenPrices,
      "solana (mainnet)",
    ),
    row(
      "onchain-pools",
      "cNGN liquidity pools on Solana",
      "/onchain/networks/solana/tokens/{cNGN}/pools",
      { page: 1 },
      getCngnSolanaPools,
      "solana (mainnet)",
    ),
  ]);
  return { plan, baseUrl, rows };
}
