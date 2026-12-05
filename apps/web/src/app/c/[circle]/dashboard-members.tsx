import { CheckCircle2, Clock, Gift } from "lucide-react";
import { Avatar } from "@/components/kolopot/members";
import { Badge } from "@/components/ui/badge";
import { shortWallet, type CircleJson } from "@/lib/client/api";

/** Members in payout order with this round's payment ("Paid ✓" / "Not paid yet"); "received their pot" is a separate note. Icon + word, never colour alone. */
export function DashboardMembers({ circle }: { circle: CircleJson }) {
  if (circle.members.length === 0) {
    return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No one has joined yet.</p>;
  }
  const emptySeats = circle.status === "open" ? circle.seatsLeft : 0;
  return (
    <ol className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
      {circle.members.map((m) => (
        <li key={m.wallet} className="flex min-h-16 items-center gap-3 px-4 py-3">
          <Avatar username={m.username} wallet={m.wallet} highlight={m.isNextRecipient} />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">
              {m.username ? `@${m.username}` : <code className="font-mono text-sm">{shortWallet(m.wallet)}</code>}
            </span>
            <span className="text-xs text-muted-foreground">
              Turn {m.slot + 1}
              {m.isNextRecipient ? " · gets this pot" : m.received ? " · received their pot" : ""}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {m.isNextRecipient && circle.status !== "active" ? (
              <Badge variant="accent">
                <Gift aria-hidden /> Next
              </Badge>
            ) : null}
            {circle.status === "active" ? (
              m.paid ? (
                <Badge variant="success">
                  Paid <CheckCircle2 aria-hidden />
                </Badge>
              ) : (
                <Badge variant="secondary">
                  <Clock aria-hidden /> Not paid yet
                </Badge>
              )
            ) : m.received ? (
              <Badge variant="secondary">
                <CheckCircle2 aria-hidden /> Received
              </Badge>
            ) : null}
          </div>
        </li>
      ))}
      {Array.from({ length: emptySeats }, (_, i) => (
        <li key={`empty-${i}`} className="flex min-h-16 items-center gap-3 px-4 py-3 text-sm text-muted-foreground">
          <span className="size-10 shrink-0 rounded-full border-2 border-dashed" aria-hidden />
          Open seat (turn {circle.members.length + i + 1})
        </li>
      ))}
    </ol>
  );
}
