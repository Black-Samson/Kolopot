import { ArrowLeft } from "lucide-react";
import {
  COINGECKO_ATTRIBUTION,
  formatNgn,
  formatRateAsOf,
  formatUsdcWithUnit,
  getCircle,
  getChatForCircle,
  getCircleHistory,
  getLatestP2pRate,
  getUsdcNgnHistory,
  historyQueryCovering,
  valueContributions,
  type Contribution,
  type ContributionValue,
  type P2pRate,
} from "@kolopot/core";
import { TestTokenNote } from "@/components/kolopot/members";
import { Notice } from "@/components/kolopot/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { isTestToken, ngnRate } from "@/lib/server/circle-json";
import { log } from "@/lib/server/telegram";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { rateWindow } from "@/lib/server/value";
import { RateChart } from "./rate-chart";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function ValueCard({ params }: { params: Promise<{ circle: string }> }) {
  const { circle: address } = await params;
  try {
    parseKey(address, "circle address");
  } catch (e) {
    if (e instanceof TxRefused) return <Notice tone="error">That link doesn&apos;t point to a circle.</Notice>;
    throw e;
  }
  const circle = await getCircle(address);
  if (!circle) return <Notice tone="error">We couldn&apos;t find this circle.</Notice>;

  const [chat, rate, history, initial, p2p] = await Promise.all([
    getChatForCircle(address).catch(() => null),
    ngnRate(),
    getCircleHistory(address, { maxTransactions: 1000 }).catch((e: unknown) => (log(`value history: ${errText(e)}`), null)),
    rateWindow("1y").catch((e: unknown) => (log(`value 1y: ${errText(e)}`), null)),
    getLatestP2pRate().catch(() => null),
  ]);

  const contributions: Contribution[] = [];
  for (const entry of history?.entries ?? []) {
    for (const ev of entry.events) if (ev.kind === "contributed" && entry.time) contributions.push({ amount: ev.amount, time: entry.time });
  }
  contributions.sort((a, b) => a.time.getTime() - b.time.getTime());

  let value: ContributionValue | null = null;
  if (rate && history) {
    try {
      const pts =
        contributions.length > 0 ? (await getUsdcNgnHistory(historyQueryCovering(contributions[0]!.time))).points : [];
      value = valueContributions(contributions, pts, rate.ngnPerUsdc);
    } catch (e) {
      log(`value contributions: ${errText(e)}`);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <a href={`/c/${address}`} className="flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowLeft className="size-4" /> {chat?.name ?? "Circle"} dashboard
      </a>

      <ContributionsCard value={value} rateMissing={!rate} historyMissing={!history} truncated={history?.truncated ?? false} />

      <Card className="gap-0 py-0">
        <CardContent className="flex flex-col gap-3 p-5">
          <h2 className="font-semibold">₦ per USDC over time</h2>
          {initial ? <RateChart initial={initial} /> : <p className="text-sm text-muted-foreground">The rate history is unavailable right now. Please try again later.</p>}
        </CardContent>
      </Card>

      <div className="flex flex-col gap-1 text-xs text-muted-foreground">
        {rate ? (
          <p>
            Official rate (CoinGecko): 1 USDC = {formatNgn(rate.ngnPerUsdc)}, {formatRateAsOf(new Date(rate.asOf))}.
          </p>
        ) : (
          <p>Today&apos;s rate is unavailable right now.</p>
        )}
        {p2p ? <P2pLine p2p={p2p} /> : null}
        <p>
          <a href={COINGECKO_ATTRIBUTION.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            {COINGECKO_ATTRIBUTION.text}
          </a>
        </p>
        {isTestToken(circle) ? <TestTokenNote /> : null}
      </div>
    </div>
  );
}

function ContributionsCard({
  value,
  rateMissing,
  historyMissing,
  truncated,
}: {
  value: ContributionValue | null;
  rateMissing: boolean;
  historyMissing: boolean;
  truncated: boolean;
}) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-col gap-3 p-5">
        <h2 className="font-semibold">Paid into this circle</h2>
        {value ? (
          <>
            <p className="text-3xl font-bold tracking-tight">{formatUsdcWithUnit(value.total)}</p>
            {value.count > 0 ? (
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-muted-foreground">In ₦ when paid</dt>
                  <dd className="font-semibold">{value.ngnWhenPaid === null ? "Unavailable" : formatNgn(value.ngnWhenPaid)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">In ₦ at today&apos;s rate</dt>
                  <dd className="font-semibold">{formatNgn(value.ngnToday)}</dd>
                </div>
              </dl>
            ) : null}
            <p className="text-sm">{value.sentence}</p>
            {value.count > 0 ? (
              <p className="text-xs text-muted-foreground">
                {value.count} {value.count === 1 ? "payment" : "payments"}, read from Solana. ₦ when paid uses CoinGecko&apos;s daily rate for each payment&apos;s day.
                {truncated ? " Only the most recent 1,000 transactions are counted." : ""}
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            {rateMissing
              ? "The naira rate is unavailable right now, so we can't value the payments."
              : historyMissing
                ? "We couldn't read the payments from Solana right now."
                : "We couldn't load the rate history right now."}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function P2pLine({ p2p }: { p2p: P2pRate }) {
  const sides = [p2p.buy !== null ? `${formatNgn(p2p.buy)} buy` : null, p2p.sell !== null ? `${formatNgn(p2p.sell)} sell` : null].filter(Boolean);
  return (
    <p>
      P2P: {sides.join(" / ")} · {p2p.source}, observed {formatRateAsOf(p2p.observedAt).replace(/^rate as of /, "")}. Entered by hand, not from CoinGecko.
    </p>
  );
}

export function ValueSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <div className="h-40 animate-pulse rounded-xl bg-muted" />
      <div className="h-72 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
