import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import { explorerAccountUrl, formatNgn, formatRateAsOf } from "@kolopot/core";
import { TestTokenNote, periodText } from "@/components/kolopot/members";
import { Money } from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { CircleJson, RateJson } from "@/lib/client/api";
import { circlePayload } from "@/lib/server/circle-payload";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { AutoRefresh } from "./auto-refresh";
import { DashboardMembers } from "./dashboard-members";
import { Timeline, TimelineSkeleton } from "./timeline";

export async function CircleDashboard({ params }: { params: Promise<{ circle: string }> }) {
  const { circle: address } = await params;
  try {
    parseKey(address, "circle address");
  } catch (e) {
    if (e instanceof TxRefused) return <Notice tone="error">That link doesn&apos;t point to a circle.</Notice>;
    throw e;
  }
  const data = await circlePayload(address);
  if (!data) return <Notice tone="error">We couldn&apos;t find this circle.</Notice>;
  const c = data.circle;
  const names = new Map(c.members.filter((m) => m.username).map((m) => [m.wallet, m.username!]));

  return (
    <div className="flex flex-col gap-5">
      <AutoRefresh everyMs={20_000} />
      <Header name={data.name} circle={c} rate={data.rate} testToken={data.testToken} />

      {c.status === "open" ? (
        <a href={`/c/${address}/join`} className={buttonVariants({ size: "lg" })}>
          Take a seat
        </a>
      ) : c.status === "active" ? (
        <a href={`/c/${address}/pay`} className={buttonVariants({ size: "lg" })}>
          {c.roundComplete ? "Release the pot" : "Pay my share"}
        </a>
      ) : null}

      <a href={`/c/${address}/value`} className={buttonVariants({ variant: "outline" })}>
        See the pot in dollars and naira
      </a>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Turn order</h2>
        <DashboardMembers circle={c} />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold text-muted-foreground">What happened</h2>
        <Suspense fallback={<TimelineSkeleton />}>
          <Timeline address={address} admin={c.admin} names={names} />
        </Suspense>
      </section>

      <RateLine rate={data.rate} />
      <a
        href={explorerAccountUrl(address)}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-2"
      >
        See this circle on Solana Explorer <ExternalLink className="size-3" />
      </a>
    </div>
  );
}

function Header({ name, circle: c, rate, testToken }: { name: string | null; circle: CircleJson; rate: RateJson | null; testToken: boolean }) {
  const paid = c.members.filter((m) => m.paid).length;
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col">
            <h1 className="text-2xl font-bold tracking-tight">{name ?? "Savings circle"}</h1>
          </div>
          <StatusBadge status={c.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {c.status === "open"
            ? `Waiting for members: ${c.members.length} of ${c.maxMembers} seats taken`
            : c.status === "active"
              ? `Round ${c.currentRound + 1} of ${c.totalRounds} · ${paid} of ${c.members.length} paid`
              : `Finished: all ${c.totalRounds} rounds done`}
        </p>
        <div className="flex flex-col gap-1">
          <p className="text-xs text-muted-foreground">Pot each round</p>
          <Money base={c.potSize} rate={rate} big />
        </div>
        {c.status === "active" ? <Progress value={(paid / Math.max(c.members.length, 1)) * 100} aria-label="Paid this round" /> : null}
        <p className="text-xs text-muted-foreground">
          Each member puts in <Money inline base={c.contributionAmount} rate={rate} /> {periodText(c.periodSeconds)}.
        </p>
        {testToken ? <TestTokenNote /> : null}
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: CircleJson["status"] }) {
  if (status === "open") return <Badge variant="warning">Filling up</Badge>;
  if (status === "active") return <Badge variant="success">Active</Badge>;
  return <Badge variant="secondary">Finished</Badge>;
}

/** "1 USDC = ₦1,355.52 · rate as of … · Data provided by CoinGecko". */
export function RateLine({ rate }: { rate: RateJson | null }) {
  if (!rate) return <p className="text-xs text-muted-foreground">₦ rate unavailable right now, so naira values are hidden.</p>;
  return (
    <p className="text-xs text-muted-foreground">
      ₦ at {formatNgn(rate.ngnPerUsdc)} per USDC, {formatRateAsOf(new Date(rate.asOf))} ·{" "}
      <a href={rate.attribution.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        {rate.attribution.text}
      </a>
    </p>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <div className="h-52 animate-pulse rounded-xl bg-muted" />
      <div className="h-11 animate-pulse rounded-lg bg-muted" />
      <div className="h-40 animate-pulse rounded-xl bg-muted" />
      <p className="text-sm text-muted-foreground">Reading the circle from Solana…</p>
    </div>
  );
}
