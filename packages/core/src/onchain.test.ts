import { describe, expect, it, vi } from "vitest";
import { createMemoryStore } from "./cache";
import type { CoinGeckoClient } from "./coingecko";
import { getCngnSolanaPools, getSolanaTokenPrices } from "./onchain";
import { CNGN_MAINNET_MINT, USDC_MAINNET_MINT } from "./tokens";

const fake = (body: unknown) => {
  const get = vi.fn(async () => body);
  return { client: { get } as unknown as CoinGeckoClient, get };
};
const cache = () => ({ memoryStore: createMemoryStore(), persistentStore: null });

describe("getSolanaTokenPrices", () => {
  it("reads both mainnet mints and keeps missing values null", async () => {
    const { client, get } = fake({
      data: {
        attributes: {
          token_prices: { [USDC_MAINNET_MINT]: "1.0024", [CNGN_MAINNET_MINT]: "0.000684" },
          h24_volume_usd: { [CNGN_MAINNET_MINT]: "0.0" },
          total_reserve_in_usd: {},
        },
      },
    });
    const r = await getSolanaTokenPrices({ client, cache: cache() });
    expect((get.mock.calls as unknown as string[][])[0]![0]).toBe(`/onchain/simple/networks/solana/token_price/${USDC_MAINNET_MINT},${CNGN_MAINNET_MINT}`);
    expect(r.usdcUsd).toBeCloseTo(1.0024);
    expect(r.cngnUsd).toBeCloseTo(0.000684);
    expect(r.cngnVolume24hUsd).toBe(0);
    expect(r.cngnReserveUsd).toBeNull();
    expect(r.responseHash).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe("getCngnSolanaPools", () => {
  it("sorts pools by reserve and sums only reported reserves", async () => {
    const { client } = fake({
      data: [
        { attributes: { name: "cNGN / SOL", address: "P2", reserve_in_usd: null, volume_usd: { h24: "5" } } },
        {
          attributes: { name: "cNGN / USDC", address: "P1", reserve_in_usd: "47244.95", volume_usd: { h24: "0.0" } },
          relationships: { dex: { data: { id: "orca" } } },
        },
      ],
    });
    const r = await getCngnSolanaPools({ client, cache: cache() });
    expect(r.pools.map((p) => p.address)).toEqual(["P1", "P2"]);
    expect(r.pools[0]!.dex).toBe("orca");
    expect(r.totalReserveUsd).toBeCloseTo(47244.95);
  });

  it("says unknown (null) when no pool reports liquidity", async () => {
    const { client } = fake({ data: [] });
    expect((await getCngnSolanaPools({ client, cache: cache() })).totalReserveUsd).toBeNull();
  });
});
