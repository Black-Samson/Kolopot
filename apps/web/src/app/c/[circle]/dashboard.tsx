import { Suspense } from "react";
import {
  ChevronRight,
  ExternalLink,
  Gift,
  History,
  LineChart,
  Share2,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { explorerAccountUrl } from "@kolopot/core";
import { DataSources } from "@/components/kolopot/data-sources";
import { GoalProgress } from "@/components/kolopot/goal-progress";
import { InviteCard } from "@/components/kolopot/invite-card";
import { TestTokenNote, periodText } from "@/components/kolopot/members";
import {
  Money,
  NairaFirst,
  PegLine,
  RateLine,
  TokenProvider,
} from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  shortWallet,
  type CircleJson,
  type PegJson,
  type RateJson,
  type TokenJson,
} from "@/lib/client/api";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { PrivateNotice } from "@/components/kolopot/private-notice";
import { circlePayloadWithLabels } from "@/lib/server/circle-payload";
import { verifyViewer, viewerCookieName } from "@/lib/server/viewer";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { webUrl } from "@/lib/server/web-url";
import { AutoRefresh } from "./auto-refresh";
import { DashboardMembers } from "./dashboard-members";
import { OnTimeRecord } from "./on-time";
import { Timeline, TimelineSkeleton } from "./timeline";

export async function CircleDashboard({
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
  // Request-time data (cookie + current time for its expiry), never prerendered.
  await io();
  const viewer = verifyViewer(
    address,
    (await cookies()).get(viewerCookieName(address))?.value,
  );
  const found = await circlePayloadWithLabels(address, viewer);
  if (!found)
    return <Notice tone="error">We couldn&apos;t find this circle.</Notice>;
  const { payload: data, labels } = found;
  const c = data.circle;
  const names = new Map(
    c.members.filter((m) => m.username).map((m) => [m.wallet, m.username!]),
  );

  return (
    <TokenProvider kind={data.token.kind}>
      {/* Phones: one column. Computers: the pot and what to do on the left, the record on the right. */}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-8">
        <AutoRefresh everyMs={20_000} />
        <div className="flex flex-col gap-4">
          <Header
            name={data.name}
            circle={c}
            rate={data.rate}
            testToken={data.testToken}
            token={data.token}
            peg={data.peg}
            address={address}
          />

          {data.isPrivate ? (
            <PrivateNotice circle={address} redacted={data.redacted} />
          ) : null}

          <GoalProgress goal={data.goal} circle={c} />

          <QuickActions
            address={address}
            status={c.status}
            roundComplete={c.roundComplete}
          />

          {c.status === "open" ? (
            <InviteCard
              name={data.name ?? "Savings circle"}
              inviteUrl={`${webUrl()}/c/${address}/join`}
              taken={c.members.length}
              total={c.maxMembers}
            />
          ) : null}
        </div>

        <div className="flex flex-col gap-4 lg:gap-6">
          <section id="members" className="flex scroll-mt-4 flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Turn order
            </h2>
            <DashboardMembers circle={c} />
          </section>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              On-time record
            </h2>
            <Suspense fallback={<TimelineSkeleton />}>
              <OnTimeRecord
                address={address}
                periodSeconds={c.periodSeconds}
                names={names}
                labels={labels}
              />
            </Suspense>
          </section>

          <section id="history" className="flex scroll-mt-4 flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Latest activity
            </h2>
            <Suspense fallback={<TimelineSkeleton />}>
              <Timeline
                address={address}
                admin={c.admin}
                names={names}
                token={data.token.kind}
                labels={labels}
              />
            </Suspense>
          </section>

          <a
            href={`/c/${address}/value`}
            className="flex items-center gap-4 rounded-xl border bg-card p-5 shadow-xs transition-colors hover:bg-muted"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <LineChart className="size-5" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-heading font-semibold">
                Your pot in dollars and naira
              </span>
              <span className="text-sm text-muted-foreground">
                The real ₦ per USDC history, any window you pick.
              </span>
            </span>
            <ChevronRight
              className="size-5 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </a>

          <div className="flex flex-col gap-2 pt-1">
            <a
              href={explorerAccountUrl(address)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-2"
            >
              See this circle on Solana Explorer{" "}
              <ExternalLink className="size-3" aria-hidden />
            </a>
            <DataSources />
          </div>
        </div>
      </div>
    </TokenProvider>
  );
}

function Header({
  name,
  circle: c,
  rate,
  testToken,
  token,
  peg,
  address,
}: {
  name: string | null;
  circle: CircleJson;
  rate: RateJson | null;
  testToken: boolean;
  token: TokenJson;
  peg: PegJson | null;
  address: string;
}) {
  const paid = c.members.filter((m) => m.paid).length;
  const recipient = c.members.find((m) => m.isNextRecipient);
  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="truncate text-2xl font-bold">
            {name ?? "Savings circle"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {c.status === "open"
              ? `Filling up: ${c.members.length} of ${c.maxMembers} seats taken`
              : c.status === "active"
                ? `Round ${c.currentRound + 1} of ${c.totalRounds}`
                : `Finished: all ${c.totalRounds} rounds done`}
          </p>
        </div>
        <StatusBadge status={c.status} />
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          {c.status === "active" && recipient
            ? `This round's pot, for ${recipient.username ? `@${recipient.username}` : shortWallet(recipient.wallet)}`
            : "Pot each round"}
        </p>
        <NairaFirst base={c.potSize} rate={rate} />
      </div>

      {c.status === "active" ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">
              {paid} of {c.members.length} paid
            </span>
            {c.roundComplete ? (
              <span className="font-semibold text-success">All in</span>
            ) : (
              <span className="text-muted-foreground">
                {c.members.length - paid} to go
              </span>
            )}
          </div>
          <Progress
            value={(paid / Math.max(c.members.length, 1)) * 100}
            aria-label={`${paid} of ${c.members.length} paid`}
          />
        </div>
      ) : null}

      <p className="text-sm text-muted-foreground">
        Each member puts in{" "}
        <Money inline base={c.contributionAmount} rate={rate} />{" "}
        {periodText(c.periodSeconds)}.
      </p>

      {c.status === "open" ? (
        <a
          href={`/c/${address}/join`}
          className={buttonVariants({ size: "lg" })}
        >
          <UserPlus aria-hidden /> Take a seat
        </a>
      ) : c.status === "active" ? (
        <a
          href={`/c/${address}/pay`}
          className={buttonVariants({
            size: "lg",
            variant: c.roundComplete ? "accent" : "default",
          })}
        >
          {c.roundComplete ? (
            <>
              <Gift aria-hidden /> Release the pot
            </>
          ) : (
            <>
              <Wallet aria-hidden /> Pay my share
            </>
          )}
        </a>
      ) : null}

      <div className="flex flex-col gap-1.5 border-t pt-3">
        <RateLine rate={rate} />
        {token.kind === "cngn" ? <PegLine peg={peg} /> : null}
        {testToken ? <TestTokenNote kind={token.kind} /> : null}
      </div>
    </section>
  );
}

/** Four rounded tiles, icon + label. */
function QuickActions({
  address,
  status,
  roundComplete,
}: {
  address: string;
  status: CircleJson["status"];
  roundComplete: boolean;
}) {
  const tiles: {
    href: string;
    label: string;
    Icon: LucideIcon;
    external?: boolean;
  }[] = [
    status === "open"
      ? { href: `/c/${address}/join`, label: "Join", Icon: UserPlus }
      : {
          href: `/c/${address}/pay`,
          label: roundComplete ? "Release" : "Pay",
          Icon: roundComplete ? Gift : Wallet,
        },
    { href: "#members", label: "Members", Icon: Users },
    { href: "#history", label: "History", Icon: History },
    {
      href: `/api/og/status/${address}`,
      label: "Status",
      Icon: Share2,
      external: true,
    },
  ];
  return (
    <nav aria-label="Quick actions" className="grid grid-cols-4 gap-2">
      {tiles.map(({ href, label, Icon, external }) => (
        <a
          key={label}
          href={href}
          {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          className="flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-xl border bg-card p-2 text-xs font-semibold shadow-xs transition-colors hover:bg-muted"
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Icon className="size-4.5" aria-hidden />
          </span>
          {label}
        </a>
      ))}
    </nav>
  );
}

function StatusBadge({ status }: { status: CircleJson["status"] }) {
  if (status === "open") return <Badge variant="warning">Filling up</Badge>;
  if (status === "active") return <Badge variant="success">Active</Badge>;
  return <Badge variant="secondary">Finished</Badge>;
}

/** "1 USDC = ₦1,355.52 · rate as of … · Data provided by CoinGecko". */
export function DashboardSkeleton() {
  return (
    <div
      className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-8"
      aria-busy="true"
    >
      <div className="flex flex-col gap-4">
        <div className="h-72 animate-pulse rounded-xl bg-muted" />
        <div className="grid grid-cols-4 gap-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-18 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Reading the circle from Solana…
        </p>
      </div>
      <div className="flex flex-col gap-4">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
