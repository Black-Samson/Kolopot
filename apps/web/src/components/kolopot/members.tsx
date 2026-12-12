import { CheckCircle2, Clock, FlaskConical, Gift } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { CircleJson } from "@/lib/client/api";
import { shortWallet } from "@/lib/client/api";
import { cn } from "@/lib/utils";

/** Two letters for the avatar: from the Telegram name, else the wallet. */
export function initials(username: string | null | undefined, wallet: string): string {
  // Private circles show "Member 3" instead of a wallet: use "M3".
  const hidden = /^Member (\d+)$/.exec(wallet);
  if (hidden && !username) return `M${hidden[1]}`;
  if (wallet === "Organiser" && !username) return "OR";
  const src = (username ?? wallet).replace(/[^A-Za-z0-9]/g, "");
  return src.slice(0, 2).toUpperCase() || "?";
}

export function Avatar({ username, wallet, highlight = false }: { username?: string | null; wallet: string; highlight?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-full font-heading text-sm font-semibold",
        highlight ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
      )}
    >
      {initials(username, wallet)}
    </span>
  );
}

/** Turn order, with who has paid this round. Status always has an icon and a word, never colour alone. */
export function Members({ circle, me }: { circle: CircleJson; me?: string | null }) {
  if (circle.members.length === 0)
    return <p className="rounded-xl border bg-card p-4 text-sm text-muted-foreground">No one has joined yet.</p>;
  const active = circle.status === "active";
  return (
    <ol className="flex flex-col divide-y overflow-hidden rounded-xl border bg-card">
      {circle.members.map((m) => (
        <li key={m.wallet} className="flex min-h-16 items-center gap-3 px-4 py-3">
          <Avatar username={m.username} wallet={m.wallet} highlight={m.isNextRecipient} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">
              {m.username ? `@${m.username}` : <code className="font-mono text-sm">{shortWallet(m.wallet)}</code>}
              {m.wallet === me ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
            </span>
            <span className="text-xs text-muted-foreground">
              Turn {m.slot + 1}
              {m.isNextRecipient ? " · gets this pot" : m.received ? " · had their turn" : ""}
            </span>
          </span>
          {active ? (
            m.paid ? (
              <Badge variant="success">
                Paid <CheckCircle2 aria-hidden />
              </Badge>
            ) : (
              <Badge variant="secondary">
                <Clock aria-hidden /> Not paid yet
              </Badge>
            )
          ) : m.isNextRecipient ? (
            <Badge variant="accent">
              <Gift aria-hidden /> Next
            </Badge>
          ) : null}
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

export function TestTokenNote({ kind = "usdc" }: { kind?: "usdc" | "cngn" }) {
  return (
    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
      <FlaskConical className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      {kind === "cngn"
        ? "Test circle: it uses devnet test cNGN, not the real cNGN. On mainnet it would use the real cNGN stablecoin."
        : "Test circle: it uses devnet test tokens, not real USDC."}
    </p>
  );
}
