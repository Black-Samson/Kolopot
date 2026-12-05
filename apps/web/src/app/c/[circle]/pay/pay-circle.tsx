"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { CheckCircle2, Gift, Send, Smartphone } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { FaucetButton } from "@/components/kolopot/faucet-button";
import { Members, TestTokenNote } from "@/components/kolopot/members";
import { Money, RateNote } from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { SolanaPayQr, useSolanaPayRequest } from "@/components/kolopot/solana-pay-qr";
import { useWalletEnvironment, WalletPanel } from "@/components/kolopot/wallet-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { api, shortWallet, type BuiltTxJson, type CircleJson } from "@/lib/client/api";
import { useCircle } from "@/lib/client/use-circle";
import { useKolopotTx } from "@/lib/client/use-kolopot-tx";

const nameOf = (c: CircleJson, wallet: string | null) => {
  const m = c.members.find((x) => x.wallet === wallet);
  return m?.username ? `@${m.username}` : wallet ? shortWallet(wallet) : "this round's member";
};

export function PayCircle({ botUsername }: { botUsername: string | null }) {
  const { circle: address } = useParams<{ circle: string }>();
  const { data, error, refresh } = useCircle(address, 5_000);
  const { publicKey } = useWallet();
  const send = useKolopotTx();
  const [busy, setBusy] = useState<null | "pay" | "release">(null);

  const reportAndRefresh = useCallback(
    async (signature: string) => {
      // The server re-reads the transaction from the chain and tells the group.
      await api("/api/tx/confirmed", { signature }).catch((e: unknown) => console.error(e));
      await refresh();
    },
    [refresh],
  );

  const onQrPaid = useCallback(
    (signature: string) => {
      toast.success("Payment received! The group has been told.");
      void reportAndRefresh(signature);
    },
    [reportAndRefresh],
  );
  const { mobile, installed } = useWalletEnvironment();
  const payable = data?.circle.status === "active" && !data.circle.roundComplete;
  const solanaPayUrl = useSolanaPayRequest(address, payable, onQrPaid);

  if (error && !data) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-muted-foreground">Loading the circle…</p>;
  const { circle: c, rate } = data;
  const me = publicKey?.toBase58() ?? null;
  const mine = c.members.find((m) => m.wallet === me);

  async function run(kind: "contribute" | "payout") {
    setBusy(kind === "contribute" ? "pay" : "release");
    const p = (async () => {
      const { signature } = await send((account) => api<BuiltTxJson>("/api/tx/build", { kind, account, circle: address }));
      await reportAndRefresh(signature);
    })();
    toast.promise(p, {
      loading: kind === "contribute" ? "Paying your share…" : "Releasing the pot…",
      success: kind === "contribute" ? "Paid! The group has been told." : "Pot released! The group has been told.",
      error: (e: Error) => e.message,
    });
    try {
      await p;
    } catch {
      // shown by the toast
    } finally {
      setBusy(null);
      await refresh();
    }
  }

  if (c.status === "open") {
    return (
      <div className="flex flex-col gap-3">
        <Notice>
          {data.name ?? "This circle"} hasn&apos;t started yet: {c.members.length} of {c.maxMembers} seats taken. Payments
          start once it&apos;s full.
        </Notice>
        <a href={`/c/${address}/join`} className={buttonVariants({ size: "lg" })}>
          Take a seat
        </a>
      </div>
    );
  }
  if (c.status === "completed") {
    return <Notice tone="success">{data.name ?? "This circle"} has finished: every member has had their turn. 🎉</Notice>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
        <div className="flex items-baseline justify-between">
          <p className="text-lg font-semibold">{data.name ?? "Savings circle"}</p>
          <p className="text-sm text-muted-foreground">
            Round {c.currentRound + 1} of {c.totalRounds}
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Each share this round</span>
          <Money base={c.contributionAmount} rate={rate} big />
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Pot for {nameOf(c, c.nextRecipient)}</span>
          <Money base={c.potSize} rate={rate} />
        </div>
        <RateNote rate={rate} />
        {data.testToken ? <TestTokenNote /> : null}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-semibold">
          {c.members.filter((m) => m.paid).length} of {c.members.length} paid
        </p>
        <Members circle={c} me={me} />
      </div>

      {c.roundComplete ? (
        <div className="flex flex-col gap-3">
          <Notice tone="success">
            <span className="flex items-center gap-2 font-semibold">
              <Gift className="size-4 text-success" /> Everyone has paid!
            </span>
            <span className="mt-1 block">
              The pot can go to {nameOf(c, c.nextRecipient)} now. Anyone can release it: the program only ever pays this
              round&apos;s member.
            </span>
          </Notice>
          <WalletPanel />
          {publicKey ? (
            <Button size="lg" variant="accent" disabled={busy !== null} onClick={() => void run("payout")}>
              {busy === "release" ? "Check your wallet…" : "Release the pot"}
            </Button>
          ) : null}
        </div>
      ) : mobile && installed.length === 0 && !publicKey ? (
        // Phone, outside a wallet app (Telegram's browser, Safari): reopen this page inside the
        // wallet app first (Phantom's browse link works on phones), where "Pay my share" works.
        // Solana Pay is the alternative: the wallet opens with the payment ready.
        <div className="flex flex-col gap-3">
          <WalletPanel mobileIntro="To pay, open this page in your wallet app:" />
          {solanaPayUrl ? (
            <>
              <a href={solanaPayUrl.toString()} className={buttonVariants({ size: "lg", variant: "outline" })}>
                <Smartphone /> Pay with Solana Pay
              </a>
              <p className="text-sm text-muted-foreground">
                Solana Pay opens your wallet app with the payment ready to approve. This page and the group update by
                themselves when it lands.
              </p>
            </>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <WalletPanel />
          {publicKey && !mine ? (
            <Notice tone="error">This wallet isn&apos;t in the circle. Switch to the wallet you joined with.</Notice>
          ) : null}
          {mine?.paid ? (
            <Notice tone="success">
              <span className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="size-4 text-success" /> You&apos;ve paid round {c.currentRound + 1}.
              </span>
              <span className="mt-1 block">Still waiting on: {c.waitingOn.map((w) => nameOf(c, w)).join(", ")}.</span>
            </Notice>
          ) : null}
          {mine && !mine.paid ? (
            <>
              <Button size="lg" disabled={busy !== null} onClick={() => void run("contribute")}>
                {busy === "pay" ? "Check your wallet…" : "Pay my share"}
              </Button>
              {data.faucetEnabled && me ? <FaucetButton wallet={me} onDone={() => void refresh()} /> : null}
            </>
          ) : null}
          {/* On a computer, the QR is the easy way to pay with the phone app. */}
          {solanaPayUrl && !mine?.paid ? <SolanaPayQr url={solanaPayUrl} open={!mobile && !publicKey} /> : null}
        </div>
      )}

      {botUsername ? (
        <a href={`https://t.me/${botUsername}`} className={buttonVariants({ variant: "ghost" })}>
          <Send /> Back to Telegram
        </a>
      ) : null}
    </div>
  );
}
