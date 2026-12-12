import { CheckCircle2, ExternalLink, HandCoins, Lock, PartyPopper, Sparkles, UserPlus, type LucideIcon } from "lucide-react";
import { explorerTxUrl, formatTokenAmount, getCircleHistory, type KolopotEvent, type TokenKindCode } from "@kolopot/core";
import { cache } from "react";

/** One history read per request, shared by the timeline and the on-time record. */
export const circleHistory = cache((address: string) => getCircleHistory(address, { maxTransactions: 200 }));
import { shortWallet } from "@/lib/client/api";
import { log } from "@/lib/server/telegram";

const timeFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
});

/** On-chain events for this circle, newest first, each linking to Solana Explorer. */
export async function Timeline({
  address,
  admin,
  names,
  token = "usdc",
  labels = null,
}: {
  address: string;
  admin: string;
  names: Map<string, string>;
  token?: TokenKindCode;
  /** Private circle, viewer not a member: wallet → "Member N" (never show the wallet). */
  labels?: Map<string, string> | null;
}) {
  let history;
  try {
    history = await circleHistory(address);
  } catch (e) {
    log(`timeline for ${address}: ${e instanceof Error ? e.message : String(e)}`);
    return (
      <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
        We couldn&apos;t load the history from Solana right now.
      </p>
    );
  }
  if (history.entries.length === 0)
    return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">Nothing has happened yet.</p>;
  const who = (w: string) =>
    labels ? (labels.get(w) ?? (w === admin ? w : "Someone")) : names.get(w) ? `@${names.get(w)}` : shortWallet(w);

  // Newest first overall: reverse the events inside a transaction too.
  const rows = history.entries.flatMap((entry) =>
    [...entry.events].reverse().map((ev, i) => (
      <li key={`${entry.signature}-${i}`} className="flex items-start gap-3 px-4 py-3 text-sm">
        <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted">
          <EventIcon kind={ev.kind} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{describe(ev, who, admin, token)}</span>
          <a
            href={explorerTxUrl(entry.signature)}
            target="_blank"
            rel="noreferrer"
            className="flex w-fit items-center gap-1 py-1 text-xs text-muted-foreground underline underline-offset-2"
          >
            {entry.time ? timeFormat.format(entry.time) : "Time unknown"} · Explorer <ExternalLink className="size-3" />
          </a>
        </div>
      </li>
    )),
  );
  const LATEST = 4;

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <ol className="flex flex-col divide-y">{rows.slice(0, LATEST)}</ol>
      {rows.length > LATEST || history.truncated ? (
        <details className="group border-t">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-center gap-1 px-4 text-sm font-semibold text-primary [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show all activity ({rows.length})</span>
            <span className="hidden group-open:inline">Show less</span>
          </summary>
          <ol className="flex flex-col divide-y border-t">{rows.slice(LATEST)}</ol>
          {history.truncated ? (
            <p className="border-t px-4 py-3 text-xs text-muted-foreground">Older activity is on Solana Explorer.</p>
          ) : null}
        </details>
      ) : null}
    </div>
  );
}

const ICONS: Record<KolopotEvent["kind"], { Icon: LucideIcon; className: string }> = {
  circleCreated: { Icon: Sparkles, className: "text-primary" },
  memberJoined: { Icon: UserPlus, className: "text-muted-foreground" },
  contributed: { Icon: CheckCircle2, className: "text-success" },
  paidOut: { Icon: HandCoins, className: "text-accent-foreground dark:text-accent" },
  circleCompleted: { Icon: PartyPopper, className: "text-primary" },
  circleClosed: { Icon: Lock, className: "text-muted-foreground" },
};

function EventIcon({ kind }: { kind: KolopotEvent["kind"] }) {
  const { Icon, className } = ICONS[kind];
  return <Icon className={`size-4 ${className}`} />;
}

function describe(ev: KolopotEvent, who: (w: string) => string, admin: string, token: TokenKindCode): string {
  switch (ev.kind) {
    case "circleCreated":
      return `Circle created by ${who(admin)}`;
    case "memberJoined":
      return `${who(ev.member)} took seat ${ev.slot + 1}` + (ev.circleStarted ? ". The circle is full: round 1 started" : "");
    case "contributed":
      return `${who(ev.member)} paid round ${ev.round + 1} · ${formatTokenAmount(ev.amount, token)}`;
    case "paidOut":
      return `${who(ev.recipient)} received the round ${ev.round + 1} pot · ${formatTokenAmount(ev.amount, token)}`;
    case "circleCompleted":
      return "Finished: every member has had their turn";
    case "circleClosed":
      return "The admin closed the circle";
  }
}

export function TimelineSkeleton() {
  return <div className="h-32 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
}
