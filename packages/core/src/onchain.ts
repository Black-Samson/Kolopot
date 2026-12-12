// CoinGecko on-chain (GeckoTerminal) data on Solana MAINNET for USDC and cNGN: DEX prices and
// cNGN liquidity pools. Our circles run on devnet with test tokens that have no market, so
// this is always labelled as mainnet market data. Nothing is guessed: missing values stay null.
// These endpoints need a CoinGecko API key (the keyless public endpoint returns 401).
import { z } from "zod";
import { cached, hashPayload } from "./cache";
import { COINGECKO_ATTRIBUTION, getCoinGeckoClient } from "./coingecko";
import { getConfig } from "./config";
import type { RatesDeps } from "./rates";
import { CNGN_MAINNET_MINT, USDC_MAINNET_MINT } from "./tokens";

export const ONCHAIN_TTL_MS = 5 * 60 * 1000;

export class OnchainNeedsKey extends Error {
  constructor() {
    super("CoinGecko's on-chain endpoints need an API key");
  }
}

interface Meta {
  source: "CoinGecko";
  fetchedAt: Date;
  attribution: typeof COINGECKO_ATTRIBUTION;
  responseHash: string;
  endpoint: { path: string; params: Record<string, string | number | boolean> };
  network: "solana";
}

const num = z
  .union([z.string(), z.number()])
  .nullable()
  .optional()
  .transform((v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  });

const TokenPriceResponse = z.object({
  data: z.object({
    attributes: z.object({
      token_prices: z.record(z.string(), num).default({}),
      h24_volume_usd: z.record(z.string(), num).optional(),
      total_reserve_in_usd: z.record(z.string(), num).optional(),
    }),
  }),
});

export interface SolanaTokenPrices extends Meta {
  usdcUsd: number | null;
  cngnUsd: number | null;
  cngnReserveUsd: number | null;
  cngnVolume24hUsd: number | null;
}

function assertKey() {
  if (getConfig().coingecko.plan === "public") throw new OnchainNeedsKey();
}

/** DEX prices on Solana mainnet for USDC and cNGN (GeckoTerminal via CoinGecko). Cached 5 min. */
export async function getSolanaTokenPrices(deps: RatesDeps = {}): Promise<SolanaTokenPrices> {
  if (!deps.client) assertKey();
  const client = deps.client ?? getCoinGeckoClient();
  const path = `/onchain/simple/networks/solana/token_price/${USDC_MAINNET_MINT},${CNGN_MAINNET_MINT}`;
  const params = { include_24hr_vol: true, include_total_reserve_in_usd: true };
  const entry = await cached(
    "onchain:solana:token_price:usdc,cngn",
    ONCHAIN_TTL_MS,
    async () => {
      const parsed = TokenPriceResponse.safeParse(await client.get<unknown>(path, params));
      if (!parsed.success) throw new Error("CoinGecko on-chain token prices were missing or malformed");
      return parsed.data;
    },
    deps.cache,
  );
  const a = entry.payload.data.attributes;
  return {
    source: "CoinGecko",
    fetchedAt: entry.fetchedAt,
    attribution: COINGECKO_ATTRIBUTION,
    responseHash: hashPayload(entry.payload),
    endpoint: { path, params },
    network: "solana",
    usdcUsd: a.token_prices[USDC_MAINNET_MINT] ?? null,
    cngnUsd: a.token_prices[CNGN_MAINNET_MINT] ?? null,
    cngnReserveUsd: a.total_reserve_in_usd?.[CNGN_MAINNET_MINT] ?? null,
    cngnVolume24hUsd: a.h24_volume_usd?.[CNGN_MAINNET_MINT] ?? null,
  };
}

const PoolsResponse = z.object({
  data: z.array(
    z.object({
      attributes: z.object({
        name: z.string(),
        address: z.string(),
        reserve_in_usd: num,
        volume_usd: z.object({ h24: num }).partial().optional(),
      }),
      relationships: z
        .object({ dex: z.object({ data: z.object({ id: z.string() }).nullable().optional() }).optional() })
        .optional(),
    }),
  ),
});

export interface CngnPool {
  name: string;
  address: string;
  dex: string | null;
  reserveUsd: number | null;
  volume24hUsd: number | null;
}

export interface CngnSolanaPools extends Meta {
  /** Top pools as CoinGecko lists them (first page), biggest first. */
  pools: CngnPool[];
  /** Sum of reserve_in_usd over the listed pools that report it; null if none do. */
  totalReserveUsd: number | null;
}

/** cNGN liquidity pools on Solana mainnet. Cached 5 min. */
export async function getCngnSolanaPools(deps: RatesDeps = {}): Promise<CngnSolanaPools> {
  if (!deps.client) assertKey();
  const client = deps.client ?? getCoinGeckoClient();
  const path = `/onchain/networks/solana/tokens/${CNGN_MAINNET_MINT}/pools`;
  const params = { page: 1 };
  const entry = await cached(
    "onchain:solana:cngn:pools",
    ONCHAIN_TTL_MS,
    async () => {
      const parsed = PoolsResponse.safeParse(await client.get<unknown>(path, params));
      if (!parsed.success) throw new Error("CoinGecko cNGN pools were missing or malformed");
      return parsed.data;
    },
    deps.cache,
  );
  const pools: CngnPool[] = entry.payload.data
    .map((p) => ({
      name: p.attributes.name,
      address: p.attributes.address,
      dex: p.relationships?.dex?.data?.id ?? null,
      reserveUsd: p.attributes.reserve_in_usd,
      volume24hUsd: p.attributes.volume_usd?.h24 ?? null,
    }))
    .sort((x, y) => (y.reserveUsd ?? -1) - (x.reserveUsd ?? -1));
  const reported = pools.filter((p) => p.reserveUsd !== null);
  return {
    source: "CoinGecko",
    fetchedAt: entry.fetchedAt,
    attribution: COINGECKO_ATTRIBUTION,
    responseHash: hashPayload(entry.payload),
    endpoint: { path, params },
    network: "solana",
    pools,
    totalReserveUsd: reported.length ? reported.reduce((s, p) => s + p.reserveUsd!, 0) : null,
  };
}
