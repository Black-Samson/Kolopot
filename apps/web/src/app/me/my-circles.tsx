"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { ChevronRight, Loader2, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { FaucetPanel } from "@/components/kolopot/faucet-panel";
import { Notice } from "@/components/kolopot/page-shell";
import { WalletPanel } from "@/components/kolopot/wallet-panel";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/client/api";

interface Row {
  address: string;
  name: string | null;
  status: "open" | "active" | "completed";
  isAdmin: boolean;
  isMember: boolean;
  hasChat: boolean;
  membersCount: number;
  maxMembers: number;
  currentRound: number;
  totalRounds: number;
  waitingCount: number;
  roundComplete: boolean;
  mySlot: number | null;
  iPaid: boolean;
  myTurnNext: boolean;
}

/** What needs doing, from this wallet's point of view, in one short line. */
function line(r: Row): string {
  if (r.status === "open")
    return `Filling up: ${r.membersCount} of ${r.maxMembers} seats taken.`;
  if (r.status === "completed")
    return `Finished: all ${r.totalRounds} rounds paid out.`;
  const round = `Round ${r.currentRound + 1} of ${r.totalRounds}.`;
  if (r.roundComplete)
    return `${round} Everyone has paid: the pot can be released.`;
  if (r.isMember && !r.iPaid)
    return `${round} You haven't paid this round yet.`;
  return `${round} Waiting on ${r.waitingCount} ${r.waitingCount === 1 ? "member" : "members"}.`;
}

function StatusBadge({ r }: { r: Row }) {
  if (r.status === "completed")
    return <Badge variant="secondary">Finished</Badge>;
  if (r.status === "open") return <Badge variant="outline">Open</Badge>;
  if (r.myTurnNext) return <Badge variant="accent">Your turn</Badge>;
  if (r.isMember && !r.iPaid) return <Badge variant="warning">Pay now</Badge>;
  return <Badge>Running</Badge>;
}

export function MyCircles() {
  const { publicKey } = useWallet();
  const wallet = publicKey?.toBase58() ?? null;
  const [state, setState] = useState<{
    wallet: string;
    rows: Row[] | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!wallet) return;
    let alive = true;
    api<{ circles: Row[] }>(`/api/me/circles?wallet=${wallet}`).then(
      (r) => alive && setState({ wallet, rows: r.circles, error: null }),
      (e: Error) => alive && setState({ wallet, rows: null, error: e.message }),
    );
    return () => {
      alive = false;
    };
  }, [wallet]);

  const current = state && state.wallet === wallet ? state : null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="w-full lg:max-w-xl">
        <WalletPanel />
      </div>
      {!wallet ? (
        <div className="w-full lg:max-w-xl">
          <Notice>Connect your wallet to see your circles.</Notice>
        </div>
      ) : !current ? (
        <p className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Reading your
          circles from Solana…
        </p>
      ) : current.error ? (
        <Notice tone="error">{current.error}</Notice>
      ) : current.rows && current.rows.length > 0 ? (
        <ul className="grid gap-2 md:grid-cols-2 md:gap-4 xl:grid-cols-3">
          {current.rows.map((r) => (
            <li key={r.address} className="flex">
              <a
                href={`/c/${r.address}`}
                className="flex w-full items-center gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors hover:bg-muted"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-heading font-semibold">
                      {r.name ?? "Savings circle"}
                    </span>
                    <StatusBadge r={r} />
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {line(r)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      r.isAdmin ? "You started it" : null,
                      r.mySlot !== null ? `Your seat: ${r.mySlot + 1}` : null,
                      r.hasChat ? "Telegram group attached" : null,
                    ]
                      .filter(Boolean)
                      .join(". ")}
                  </span>
                </span>
                <ChevronRight
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Notice>
          This wallet hasn&apos;t started or joined a circle yet. Start one, or
          open an invite link someone sent you.
        </Notice>
      )}
      <div className="flex w-full flex-col gap-4 lg:max-w-xl">
        <a
          href="/start"
          className={buttonVariants({
            size: "lg",
            variant: current?.rows?.length ? "outline" : "default",
          })}
        >
          <Plus aria-hidden /> Start a new circle
        </a>
        <FaucetPanel />
      </div>
    </div>
  );
}
