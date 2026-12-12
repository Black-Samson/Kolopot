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
import { circleToken, isTestToken, ngnRate } from "@/lib/server/circle-json";
import { DataSources } from "@/components/kolopot/data-sources";
import { MarketCheck } from "./market-check";
import { log } from "@/lib/server/telegram";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { rateWindow } from "@/lib/server/value";
import { RateChart } from "./rate-chart";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function ValueCard({
  params,
}: {
  params: Promise<{ circle: string }>;
}) {
  const { circle: address } = await params;
  try {
    parseKey(address, "circle address");
  } catch (e) {
    if (e instanceof TxRefused)
      return (
        <Notice tone="error">That link doesn&apos;t point to a circle.</Notice>
      );
    throw e;
  }
  const circle = await getCircle(address);
  if (!circle)
    return <Notice tone="error">We couldn&apos;t find this circle.</Notice>;

  const [chat, rate, history, initial, p2p] = await Promise.all([
    getChatForCircle(address).catch(() => null),
    ngnRate(),
    getCircleHistory(address, { maxTransactions: 1000 }).catch(
      (e: unknown) => (log(`value history: ${errText(e)}`), null),
    ),
    rateWindow("1y").catch(
      (e: unknown) => (log(`value 1y: ${errText(e)}`), null),
    ),
    getLatestP2pRate().catch(() => null),
  ]);

  const token = circleToken(circle);
  const contributions: Contribution[] = [];
  for (const entry of history?.entries ?? []) {
    for (const ev of entry.events)
      if (ev.kind === "contributed" && entry.time)
        contributions.push({ amount: ev.amount, time: entry.time });
  }
  contributions.sort((a, b) => a.time.getTime() - b.time.getTime());

  let value: ContributionValue | null = null;
  if (rate && history && token.kind === "usdc") {
    try {
      const pts =
        contributions.length > 0
          ? (
              await getUsdcNgnHistory(
                historyQueryCovering(contributions[0]!.time),
              )
            ).points
          : [];
      value = valueContributions(contributions, pts, rate.ngnPerUsdc);
    } catch (e) {
      log(`value contributions: ${errText(e)}`);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <a
        href={`/c/${address}`}
        className="flex min-h-11 w-fit items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> {chat?.name ?? "Circle"}{" "}
        dashboard
      </a>

      {/* Phones: paid-in, chart, market check. Computers: chart on the right, the rest on the left. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-x-8 lg:gap-y-6">
        <div className="lg:col-start-1 lg:row-start-1">
          {token.kind === "cngn" ? (
            <Notice>
              This circle saves in naira (cNGN), so the naira amounts members
              pay and receive don&apos;t change with the dollar rate. The chart
              shows how the naira moved against the dollar (USDC) over the same
              time.
            </Notice>
          ) : (
            <ContributionsCard
              value={value}
              rateMissing={!rate}
              historyMissing={!history}
              truncated={history?.truncated ?? false}
            />
          )}
        </div>

        <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:p-6">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-lg font-semibold">₦ per USDC over time</h2>
            <p className="text-sm text-muted-foreground">
              Pick a window. The line is the real daily rate, up or down.
            </p>
          </div>
          {initial ? (
            <RateChart initial={initial} />
          ) : (
            <p className="text-sm text-muted-foreground">
              The rate history is unavailable right now. Please try again later.
            </p>
          )}
          <div className="flex flex-col gap-1.5 border-t pt-3 text-xs leading-relaxed text-muted-foreground">
            {rate ? (
              <p className="tabular-nums">
                Official rate (CoinGecko): 1 USDC = {formatNgn(rate.ngnPerUsdc)}
                , {formatRateAsOf(new Date(rate.asOf))}.
              </p>
            ) : (
              <p>Today&apos;s rate is unavailable right now.</p>
            )}
            {p2p ? <P2pLine p2p={p2p} /> : null}
            <p>
              <a
                href={COINGECKO_ATTRIBUTION.url}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-foreground"
              >
                {COINGECKO_ATTRIBUTION.text}
              </a>
            </p>
          </div>
        </section>

        <div className="lg:col-start-1 lg:row-start-2">
          <MarketCheck ngnPerUsdc={rate?.ngnPerUsdc ?? null} />
        </div>
      </div>

      {isTestToken(circle) ? <TestTokenNote kind={token.kind} /> : null}
      <DataSources />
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
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
      <h2 className="text-sm font-semibold text-muted-foreground">
        Paid into this circle so far
      </h2>
      {value ? (
        <>
          {/* ₦ big first (at today's rate, labelled), the exact USDC under it. */}
          <div className="flex flex-col gap-1.5">
            <p className="font-heading text-[2.5rem] font-bold leading-none tracking-tight tabular-nums">
              {formatNgn(value.ngnToday)}
            </p>
            <p className="text-sm font-medium text-muted-foreground tabular-nums">
              {formatUsdcWithUnit(value.total)} · valued at today&apos;s rate
            </p>
          </div>
          {value.count > 0 ? (
            <dl className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-muted p-3">
                <dt className="text-xs text-muted-foreground">
                  In ₦ when paid
                </dt>
                <dd className="font-heading font-semibold tabular-nums">
                  {value.ngnWhenPaid === null
                    ? "Unavailable"
                    : formatNgn(value.ngnWhenPaid)}
                </dd>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <dt className="text-xs text-muted-foreground">
                  In ₦ at today&apos;s rate
                </dt>
                <dd className="font-heading font-semibold tabular-nums">
                  {formatNgn(value.ngnToday)}
                </dd>
              </div>
            </dl>
          ) : null}
          <p className="text-sm leading-relaxed">{value.sentence}</p>
          {value.count > 0 ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {value.count} {value.count === 1 ? "payment" : "payments"}, read
              from Solana. ₦ when paid uses CoinGecko&apos;s daily rate for each
              payment&apos;s day.
              {truncated
                ? " Only the most recent 1,000 transactions are counted."
                : ""}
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
    </section>
  );
}

function P2pLine({ p2p }: { p2p: P2pRate }) {
  const sides = [
    p2p.buy !== null ? `${formatNgn(p2p.buy)} buy` : null,
    p2p.sell !== null ? `${formatNgn(p2p.sell)} sell` : null,
  ].filter(Boolean);
  return (
    <p>
      P2P: {sides.join(" / ")} · {p2p.source}, observed{" "}
      {formatRateAsOf(p2p.observedAt).replace(/^rate as of /, "")}. Entered by
      hand, not from CoinGecko.
    </p>
  );
}

export function ValueSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div className="h-56 animate-pulse rounded-xl bg-muted" />
      <div className="h-72 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
