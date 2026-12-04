"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { CheckCircle2, Send, Wallet } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Members, periodText, TestTokenNote } from "@/components/kolopot/members";
import { Money, RateNote } from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { WalletPanel } from "@/components/kolopot/wallet-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { api, type BuiltTxJson } from "@/lib/client/api";
import { useCircle } from "@/lib/client/use-circle";
import { useKolopotTx } from "@/lib/client/use-kolopot-tx";

export function JoinCircle({ botUsername }: { botUsername: string | null }) {
  const { circle: address } = useParams<{ circle: string }>();
  const { data, error, refresh } = useCircle(address, 10_000);
  const { publicKey } = useWallet();
  const send = useKolopotTx();
  const [busy, setBusy] = useState(false);

  if (error && !data) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-muted-foreground">Loading the circle…</p>;
  const { circle: c, rate } = data;
  const me = publicKey?.toBase58() ?? null;
  const mySeat = c.members.find((m) => m.wallet === me);

  async function join() {
    setBusy(true);
    const run = async () => {
      const { signature } = await send((account) => api<BuiltTxJson>("/api/tx/build", { kind: "join", account, circle: address }));
      // Tell the group (the server re-reads the transaction from the chain). Don't fail the join if this hiccups.
      await api("/api/tx/confirmed", { signature }).catch((e: unknown) => console.error(e));
    };
    const p = run();
    toast.promise(p, { loading: "Taking your seat…", success: "You're in!", error: (e: Error) => e.message });
    try {
      await p;
    } catch {
      // shown by the toast
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <p className="text-lg font-semibold">{data.name ?? "Savings circle"}</p>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">You&apos;ll put in, {periodText(c.periodSeconds)}</span>
          <Money base={c.contributionAmount} rate={rate} />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">When it&apos;s your turn, you get the pot</span>
          <Money base={c.potSize} rate={rate} />
        </div>
        <RateNote rate={rate} />
        {data.testToken ? <TestTokenNote /> : null}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">
          Turn order · {c.members.length} of {c.maxMembers} seats taken
        </p>
        <Members circle={c} me={me} />
        <p className="text-xs text-muted-foreground">Turns go in the order people join.</p>
      </div>

      {mySeat ? (
        <div className="flex flex-col gap-3">
          <Notice tone="success">
            <span className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="size-4 text-success" /> You have seat {mySeat.slot + 1}.
            </span>
            <span className="mt-1 block">
              {c.status === "open"
                ? "Payments start once every seat is taken. The bot will tell the group."
                : "The circle has started. Use /pay in the group, or pay here."}
            </span>
          </Notice>
          {c.status === "active" ? (
            <a href={`/c/${address}/pay`} className={buttonVariants({ size: "lg" })}>
              <Wallet /> Pay my share
            </a>
          ) : null}
          {botUsername ? (
            <a href={`https://t.me/${botUsername}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Send /> Go back to Telegram
            </a>
          ) : null}
        </div>
      ) : c.status !== "open" ? (
        <Notice>{c.status === "completed" ? "This circle has finished." : "This circle is full and has started."}</Notice>
      ) : (
        <>
          <WalletPanel />
          {publicKey ? (
            <Button size="lg" disabled={busy} onClick={() => void join()}>
              {busy ? "Check your wallet…" : `Take seat ${c.members.length + 1}`}
            </Button>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Joining is free apart from a tiny network fee. It also sets up your USDC account so you can pay and be paid.
          </p>
        </>
      )}
    </div>
  );
}
