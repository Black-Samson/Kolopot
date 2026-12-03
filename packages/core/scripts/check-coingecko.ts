// Prints live rates and the first/last ₦ per USDC points for several windows, so the
// numbers can be checked against CLAUDE.md ("CoinGecko facts").
//
//   pnpm --filter @kolopot/core check-coingecko
//
// Never prints the API key: only whether one is configured.
import {
  COINGECKO_ATTRIBUTION,
  formatNgn,
  getConfig,
  getLiveRates,
  getUsdcNgnHistory,
  type HistoryQuery,
  type UsdcNgnHistory,
} from "../src/index";

const pct = (a: number, b: number) => `${(((b - a) / a) * 100).toFixed(2)}%`;
const iso = (d: Date) => d.toISOString().replace(".000Z", "Z");

function printHistory(label: string, h: UsdcNgnHistory) {
  const first = h.points[0];
  const last = h.points.at(-1);
  console.log(`\n${label}`);
  if (!first || !last) {
    console.log("  No data returned (unavailable).");
    return;
  }
  console.log(`  points: ${h.points.length}`);
  console.log(`  first: ${first.date} (${iso(first.timestamp)})  ${formatNgn(first.ngnPerUsdc)} per USDC`);
  console.log(`  last:  ${last.date} (${iso(last.timestamp)})  ${formatNgn(last.ngnPerUsdc)} per USDC`);
  console.log(`  change in ₦ per USDC: ${pct(first.ngnPerUsdc, last.ngnPerUsdc)}`);
}

async function tryHistory(label: string, q: HistoryQuery) {
  try {
    printHistory(label, await getUsdcNgnHistory(q));
  } catch (e) {
    console.log(`\n${label}\n  Unavailable: ${e instanceof Error ? e.message : String(e)}`);
  }
}

async function main() {
  const { coingecko } = getConfig();
  console.log(`CoinGecko base URL: ${coingecko.baseUrl}`);
  console.log(`Key header: ${coingecko.apiKeyHeader} · key configured: ${coingecko.apiKey ? "yes" : "no"}`);

  const live = await getLiveRates();
  console.log(`\nLive rates (fetched ${iso(live.fetchedAt)})`);
  console.log(`  1 USDC = ${formatNgn(live.usdc.ngn)} · $${live.usdc.usd}  (updated ${iso(live.usdc.lastUpdatedAt)})`);
  console.log(`  1 SOL  = ${formatNgn(live.sol.ngn)} · $${live.sol.usd}  (updated ${iso(live.sol.lastUpdatedAt)})`);

  await tryHistory("History days=365 (market_chart, daily)", { days: 365 });
  await tryHistory("History days=max (market_chart, daily)", { days: "max" });
  await tryHistory("History range 2023-01-01 → now (market_chart/range)", {
    from: new Date("2023-01-01T00:00:00Z"),
    to: new Date(),
  });

  console.log(`\nCLAUDE.md reference: ₦1,447.92 on 3 Dec 2025 → ≈ ₦1,357.10 on 2 Dec 2026 (naira strengthened ~6.3%).`);
  console.log(`${COINGECKO_ATTRIBUTION.text} (${COINGECKO_ATTRIBUTION.url})`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
