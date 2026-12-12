import {
  COINGECKO_ATTRIBUTION,
  formatNgn,
  formatRateAsOf,
  getCngnPeg,
  getCngnSolanaPools,
  getSolanaTokenPrices,
  OnchainNeedsKey,
} from "@kolopot/core";
import { ExternalLink } from "lucide-react";
import { log } from "@/lib/server/telegram";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const usdPrecise = (n: number) => `$${n.toPrecision(4)}`;
const fetchedFmt = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
  timeZoneName: "short",
});

type Result<T> = { ok: true; value: T } | { ok: false; needsKey: boolean };

async function attempt<T>(
  what: string,
  f: () => Promise<T>,
): Promise<Result<T>> {
  try {
    return { ok: true, value: await f() };
  } catch (e) {
    if (e instanceof OnchainNeedsKey) return { ok: false, needsKey: true };
    log(`market check ${what}: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, needsKey: false };
  }
}

const unavailable = (r: { needsKey: boolean }) =>
  r.needsKey
    ? "Unavailable: CoinGecko's on-chain data needs an API key."
    : "Unavailable right now.";

/**
 * Peg check on Solana + cNGN liquidity, from CoinGecko's on-chain (GeckoTerminal) data for the
 * REAL tokens on Solana mainnet. Our devnet test tokens have no market; the card says so.
 */
export async function MarketCheck({
  ngnPerUsdc,
}: {
  ngnPerUsdc: number | null;
}) {
  const [peg, prices, pools] = await Promise.all([
    attempt("peg", () => getCngnPeg()),
    attempt("prices", () => getSolanaTokenPrices()),
    attempt("pools", () => getCngnSolanaPools()),
  ]);
  // cNGN's DEX price in naira: its USD price on Solana × today's ₦ per USDC (both CoinGecko).
  const cngnDexNgn =
    prices.ok && prices.value.cngnUsd !== null && ngnPerUsdc
      ? prices.value.cngnUsd * ngnPerUsdc
      : null;

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-lg font-semibold">Peg check on Solana</h2>
        <p className="text-sm text-muted-foreground">
          Market data for the real USDC and cNGN on Solana mainnet. Our test
          tokens on devnet have no market.
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="flex flex-col gap-0.5 rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">cNGN, all markets</dt>
          <dd className="font-heading text-lg font-semibold tabular-nums">
            {peg.ok ? formatNgn(peg.value.ngnPerCngn) : "Unavailable"}
          </dd>
          <dd className="text-xs text-muted-foreground tabular-nums">
            {peg.ok
              ? `${Math.abs(peg.value.deviationPct).toFixed(1)}% ${peg.value.deviationPct < 0 ? "below" : "above"} ₦1`
              : null}
          </dd>
        </div>
        <div className="flex flex-col gap-0.5 rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">
            cNGN on Solana DEXes
          </dt>
          <dd className="font-heading text-lg font-semibold tabular-nums">
            {cngnDexNgn !== null ? formatNgn(cngnDexNgn) : "Unavailable"}
          </dd>
          <dd className="text-xs text-muted-foreground tabular-nums">
            {prices.ok && prices.value.cngnUsd !== null
              ? usdPrecise(prices.value.cngnUsd)
              : null}
          </dd>
        </div>
        <div className="col-span-2 flex flex-col gap-0.5 rounded-lg bg-muted p-3">
          <dt className="text-xs text-muted-foreground">
            USDC on Solana DEXes
          </dt>
          <dd className="font-heading text-lg font-semibold tabular-nums">
            {prices.ok && prices.value.usdcUsd !== null
              ? `$${prices.value.usdcUsd.toFixed(4)}`
              : "Unavailable"}
          </dd>
        </div>
      </dl>
      {!prices.ok ? (
        <p className="text-xs text-muted-foreground">{unavailable(prices)}</p>
      ) : null}

      <div className="flex flex-col gap-2 border-t pt-4">
        <h3 className="font-semibold">cNGN liquidity on Solana</h3>
        {pools.ok ? (
          pools.value.pools.length > 0 ? (
            <>
              <p className="text-sm tabular-nums">
                {pools.value.totalReserveUsd !== null
                  ? `${usd.format(pools.value.totalReserveUsd)} in ${pools.value.pools.length} pool${pools.value.pools.length === 1 ? "" : "s"} CoinGecko lists.`
                  : "CoinGecko lists pools but no liquidity figure for them."}
                {prices.ok && prices.value.cngnVolume24hUsd !== null
                  ? ` 24-hour trading volume: ${usd.format(prices.value.cngnVolume24hUsd)}.`
                  : ""}
              </p>
              <ul className="flex flex-col gap-1 text-sm">
                {pools.value.pools.slice(0, 5).map((p) => (
                  <li
                    key={p.address}
                    className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                  >
                    <a
                      href={`https://www.geckoterminal.com/solana/pools/${p.address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 underline underline-offset-2"
                    >
                      {p.name}
                      {p.dex ? (
                        <span className="text-muted-foreground">
                          {" "}
                          on {p.dex}
                        </span>
                      ) : null}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                    <span className="tabular-nums">
                      {p.reserveUsd !== null ? usd.format(p.reserveUsd) : "n/a"}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              CoinGecko lists no cNGN pools on Solana right now.
            </p>
          )
        ) : (
          <p className="text-sm text-muted-foreground">{unavailable(pools)}</p>
        )}
      </div>

      <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
        {peg.ok
          ? `cNGN price ${formatRateAsOf(peg.value.lastUpdatedAt)}. `
          : ""}
        {prices.ok
          ? `On-chain data fetched ${fetchedFmt.format(prices.value.fetchedAt)}. `
          : ""}
        <a
          href={COINGECKO_ATTRIBUTION.url}
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          {COINGECKO_ATTRIBUTION.text}
        </a>
      </p>
    </section>
  );
}
