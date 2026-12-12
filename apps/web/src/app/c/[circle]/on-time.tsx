import { memberReliability } from "@kolopot/core";
import { shortWallet } from "@/lib/client/api";
import { log } from "@/lib/server/telegram";
import { circleHistory } from "./timeline";

/**
 * "Paid on time in 4 of 5 rounds" per member, from the program's own events on Solana.
 * On time = within one period of the round's start. Only finished rounds count.
 */
export async function OnTimeRecord({
  address,
  periodSeconds,
  names,
  labels,
}: {
  address: string;
  periodSeconds: number;
  names: Map<string, string>;
  labels: Map<string, string> | null;
}) {
  let records;
  try {
    records = memberReliability((await circleHistory(address)).entries, periodSeconds);
  } catch (e) {
    log(`on-time record for ${address}: ${e instanceof Error ? e.message : String(e)}`);
    return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">The payment record is unavailable right now.</p>;
  }
  const judged = records.filter((r) => r.rounds > 0);
  if (judged.length === 0) {
    return (
      <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">
        No finished rounds yet. Once a pot has been paid out, each member&apos;s on-time record shows here.
      </p>
    );
  }
  const who = (w: string) => (labels ? (labels.get(w) ?? "Member") : names.get(w) ? `@${names.get(w)}` : shortWallet(w));
  return (
    <div className="flex flex-col gap-2">
      <ul className="divide-y rounded-xl border bg-card">
        {records.map((r) => (
          <li key={r.wallet} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
            <span className="font-medium">{who(r.wallet)}</span>
            <span className="text-muted-foreground tabular-nums">
              {r.rounds === 0 ? "No finished rounds yet" : `On time in ${r.onTime} of ${r.rounds} ${r.rounds === 1 ? "round" : "rounds"}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-relaxed text-muted-foreground">
        From the payments recorded on Solana. On time means paid within one {periodSeconds >= 28 * 86400 ? "month" : "week"} of the
        round starting. Only finished rounds count.
      </p>
    </div>
  );
}
