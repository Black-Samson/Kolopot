import { CheckCircle2, Clock } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { shortWallet, type CircleJson, type MemberJson } from "@/lib/client/api";

/** Members in payout order with this round's paid / waiting state. */
export function DashboardMembers({ circle }: { circle: CircleJson }) {
  if (circle.members.length === 0) {
    return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No one has joined yet.</p>;
  }
  const emptySeats = circle.status === "open" ? circle.seatsLeft : 0;
  return (
    <ol className="flex flex-col divide-y rounded-xl border bg-card">
      {circle.members.map((m) => (
        <li key={m.wallet} className="flex items-center gap-3 px-4 py-3">
          <Avatar className="size-9">
            <AvatarFallback className="text-xs font-semibold">{initials(m)}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm font-medium">
              {m.username ? `@${m.username}` : <code className="font-mono">{shortWallet(m.wallet)}</code>}
            </span>
            <span className="text-xs text-muted-foreground">Turn {m.slot + 1}</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {m.isNextRecipient ? <Badge variant="accent">Next</Badge> : null}
            {m.received ? <Badge variant="secondary">Received ✔</Badge> : null}
            {circle.status === "active" ? (
              m.paid ? (
                <Badge variant="success">
                  <CheckCircle2 /> Paid
                </Badge>
              ) : (
                <Badge variant="outline" className="text-muted-foreground">
                  <Clock /> Waiting
                </Badge>
              )
            ) : null}
          </div>
        </li>
      ))}
      {Array.from({ length: emptySeats }, (_, i) => (
        <li key={`empty-${i}`} className="flex items-center gap-3 px-4 py-3 text-sm text-muted-foreground">
          <span className="size-9 rounded-full border border-dashed" />
          Open seat (turn {circle.members.length + i + 1})
        </li>
      ))}
    </ol>
  );
}

function initials(m: MemberJson): string {
  if (m.username) return m.username.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
  return m.wallet.slice(0, 2).toUpperCase();
}
