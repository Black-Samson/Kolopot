import { CheckCircle2, ExternalLink, HandCoins, Lock, PartyPopper, Sparkles, UserPlus, type LucideIcon } from "lucide-react";
import { explorerTxUrl, formatUsdcWithUnit, getCircleHistory, type KolopotEvent } from "@kolopot/core";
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
export async function Timeline({ address, admin, names }: { address: string; admin: string; names: Map<string, string> }) {
  let history;
  try {
    history = await getCircleHistory(address, { maxTransactions: 200 });
  } catch (e) {
    log(`timeline for ${address}: ${e instanceof Error ? e.message : String(e)}`);
    return <p className="text-sm text-muted-foreground">We couldn&apos;t load the history from Solana right now.</p>;
  }
  if (history.entries.length === 0) return <p className="text-sm text-muted-foreground">Nothing has happened yet.</p>;
  const who = (w: string) => (names.get(w) ? `@${names.get(w)}` : shortWallet(w));

  return (
    <ol className="flex flex-col divide-y rounded-xl border bg-card">
      {history.entries.flatMap((entry) =>
        // Newest first overall: reverse the events inside a transaction too.
        [...entry.events].reverse().map((ev, i) => (
          <li key={`${entry.signature}-${i}`} className="flex items-start gap-3 px-4 py-3 text-sm">
            <span aria-hidden className="pt-0.5">
              <EventIcon kind={ev.kind} />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span>{describe(ev, who, admin)}</span>
              <a
                href={explorerTxUrl(entry.signature)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1 text-xs text-muted-foreground underline underline-offset-2"
              >
                {entry.time ? timeFormat.format(entry.time) : "Time unknown"} · Explorer <ExternalLink className="size-3" />
              </a>
            </div>
          </li>
        )),
      )}
      {history.truncated ? <li className="px-4 py-3 text-xs text-muted-foreground">Older activity is on Solana Explorer.</li> : null}
    </ol>
  );
}

const ICONS: Record<KolopotEvent["kind"], { Icon: LucideIcon; className: string }> = {
  circleCreated: { Icon: Sparkles, className: "text-primary" },
  memberJoined: { Icon: UserPlus, className: "text-muted-foreground" },
  contributed: { Icon: CheckCircle2, className: "text-success" },
  paidOut: { Icon: HandCoins, className: "text-accent-foreground" },
  circleCompleted: { Icon: PartyPopper, className: "text-primary" },
  circleClosed: { Icon: Lock, className: "text-muted-foreground" },
};

function EventIcon({ kind }: { kind: KolopotEvent["kind"] }) {
  const { Icon, className } = ICONS[kind];
  return <Icon className={`size-4 ${className}`} />;
}

function describe(ev: KolopotEvent, who: (w: string) => string, admin: string): string {
  switch (ev.kind) {
    case "circleCreated":
      return `Circle created by ${who(admin)}`;
    case "memberJoined":
      return `${who(ev.member)} took seat ${ev.slot + 1}` + (ev.circleStarted ? ". The circle is full: round 1 started" : "");
    case "contributed":
      return `${who(ev.member)} paid round ${ev.round + 1} · ${formatUsdcWithUnit(ev.amount)}`;
    case "paidOut":
      return `${who(ev.recipient)} received the round ${ev.round + 1} pot · ${formatUsdcWithUnit(ev.amount)}`;
    case "circleCompleted":
      return "Finished: every member has had their turn";
    case "circleClosed":
      return "The admin closed the circle";
  }
}

export function TimelineSkeleton() {
  return <div className="h-32 animate-pulse rounded-xl bg-muted" aria-busy="true" />;
}
