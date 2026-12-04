import { CheckCircle2, Clock, Target } from "lucide-react";
import type { CircleJson } from "@/lib/client/api";
import { shortWallet } from "@/lib/client/api";

/** Turn order, with who has paid this round. */
export function Members({ circle, me }: { circle: CircleJson; me?: string | null }) {
  if (circle.members.length === 0) return <p className="text-sm text-muted-foreground">No one has joined yet.</p>;
  return (
    <ol className="flex flex-col divide-y rounded-xl border bg-card">
      {circle.members.map((m) => (
        <li key={m.wallet} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
          <span className="flex items-center gap-2">
            <span className="w-5 text-muted-foreground">{m.slot + 1}.</span>
            {m.username ? <span>@{m.username}</span> : <code className="font-mono">{shortWallet(m.wallet)}</code>}
            {m.wallet === me ? <span className="text-xs text-muted-foreground">(you)</span> : null}
          </span>
          <span className="flex items-center gap-1 text-xs">
            {m.isNextRecipient ? (
              <span className="flex items-center gap-1 text-accent-foreground">
                <Target className="size-3.5" /> gets this pot
              </span>
            ) : m.received ? (
              <span className="text-muted-foreground">had their turn</span>
            ) : null}
            {circle.status === "active" ? (
              m.paid ? (
                <CheckCircle2 className="size-4 text-success" aria-label="paid" />
              ) : (
                <Clock className="size-4 text-muted-foreground" aria-label="not paid yet" />
              )
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function periodText(seconds: number): string {
  if (seconds === 7 * 86400) return "every week";
  if (seconds === 30 * 86400) return "every month";
  if (seconds % 86400 === 0) return `every ${seconds / 86400} days`;
  return `every ${Math.round(seconds / 3600)} hours`;
}

export function TestTokenNote() {
  return <p className="text-xs text-muted-foreground">🧪 Test circle: it uses devnet test tokens, not real USDC.</p>;
}
