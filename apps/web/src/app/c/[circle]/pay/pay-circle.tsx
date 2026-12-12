"use client";

import { formatTokenAmount } from "@kolopot/core/format";
import { useWallet } from "@solana/wallet-adapter-react";
import { Gift, Loader2, Send, Smartphone } from "lucide-react";
import { useParams } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { FaucetButton } from "@/components/kolopot/faucet-button";
import { Members, TestTokenNote } from "@/components/kolopot/members";
import {
  NairaFirst,
  PayAmountNote,
  payLabel,
  PegLine,
  RateNote,
  TokenProvider,
} from "@/components/kolopot/money";
import { ActionBar, Notice, Panel } from "@/components/kolopot/page-shell";
import { PaidTick } from "@/components/kolopot/paid-tick";
import { PrivateNotice } from "@/components/kolopot/private-notice";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  SolanaPayQr,
  useSolanaPayRequest,
} from "@/components/kolopot/solana-pay-qr";
import {
  useWalletEnvironment,
  WalletPanel,
} from "@/components/kolopot/wallet-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  api,
  shortWallet,
  type BuiltTxJson,
  type CircleJson,
} from "@/lib/client/api";
import { useCircle } from "@/lib/client/use-circle";
import { useKolopotTx } from "@/lib/client/use-kolopot-tx";

const nameOf = (c: CircleJson, wallet: string | null) => {
  const m = c.members.find((x) => x.wallet === wallet);
  return m?.username
    ? `@${m.username}`
    : wallet
      ? shortWallet(wallet)
      : "this round's member";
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
      await api("/api/tx/confirmed", { signature }).catch((e: unknown) =>
        console.error(e),
      );
      await refresh();
    },
    [refresh],
  );

  const onQrPaid = useCallback(
    (signature: string) => {
      toast.success(
        data?.hasChat
          ? "Payment received! The group has been told."
          : "Payment received!",
      );
      void reportAndRefresh(signature);
    },
    [reportAndRefresh, data?.hasChat],
  );
  const { mobile, installed } = useWalletEnvironment();
  const payable =
    data?.circle.status === "active" && !data.circle.roundComplete;
  const solanaPayUrl = useSolanaPayRequest(address, payable, onQrPaid);

  if (error && !data) return <Notice tone="error">{error}</Notice>;
  if (!data)
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading the
        circle…
      </p>
    );
  const { circle: c, rate } = data;
  const me = publicKey?.toBase58() ?? null;
  const mine = c.members.find((m) => m.wallet === me);

  async function run(kind: "contribute" | "payout") {
    setBusy(kind === "contribute" ? "pay" : "release");
    const p = (async () => {
      const { signature } = await send((account) =>
        api<BuiltTxJson>("/api/tx/build", { kind, account, circle: address }),
      );
      await reportAndRefresh(signature);
    })();
    toast.promise(p, {
      loading:
        kind === "contribute"
          ? "Approve in your wallet, then we confirm it on Solana…"
          : "Approve in your wallet, then we release the pot on Solana…",
      success: `${kind === "contribute" ? "Paid!" : "Pot released!"}${data?.hasChat ? " The group has been told." : ""}`,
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
      <div className="flex flex-col gap-4">
        <Notice>
          <span className="font-semibold text-foreground">
            {data.name ?? "This circle"} hasn&apos;t started yet.
          </span>{" "}
          {c.members.length} of {c.maxMembers} seats taken. Payments start once
          it&apos;s full.
        </Notice>
        <a
          href={`/c/${address}/join`}
          className={buttonVariants({ size: "lg" })}
        >
          Take a seat
        </a>
      </div>
    );
  }
  if (c.status === "completed") {
    return (
      <Notice tone="success">
        <span className="flex items-center gap-3">
          <PaidTick />
          <span>
            <span className="block font-semibold">
              {data.name ?? "This circle"} has finished.
            </span>
            Every member has had their turn.
          </span>
        </span>
      </Notice>
    );
  }

  const paidCount = c.members.filter((m) => m.paid).length;

  return (
    <TokenProvider kind={data.token.kind}>
      {/* Phones: one column. Computers: the round on the left, paying on the right. */}
      <div className="flex flex-1 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          {data.isPrivate ? (
            <PrivateNotice
              circle={address}
              redacted={data.redacted}
              onUnlocked={() => void refresh()}
            />
          ) : null}
          {/* Pot card: ₦ big first, the exact USDC under it. */}
          <Panel>
            <div className="flex items-center justify-between gap-3">
              <p className="truncate font-heading text-lg font-semibold">
                {data.name ?? "Savings circle"}
              </p>
              <Badge variant="outline" className="shrink-0">
                Round {c.currentRound + 1} of {c.totalRounds}
              </Badge>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm text-muted-foreground">
                Pot for {nameOf(c, c.nextRecipient)}
              </span>
              <NairaFirst base={c.potSize} rate={rate} />
            </div>
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-semibold">
                  {paidCount} of {c.members.length} paid
                </span>
                {c.waitingOn.length > 0 ? (
                  <span className="text-muted-foreground">
                    {c.waitingOn.length} to go
                  </span>
                ) : (
                  <span className="font-semibold text-success">All in</span>
                )}
              </div>
              <Progress
                value={(paidCount / Math.max(1, c.members.length)) * 100}
                aria-label={`${paidCount} of ${c.members.length} paid`}
              />
            </div>
            <div className="flex flex-col gap-1.5 border-t pt-3">
              {data.token.kind === "cngn" ? (
                <PegLine peg={data.peg} />
              ) : (
                <RateNote rate={rate} />
              )}
              {data.testToken ? <TestTokenNote kind={data.token.kind} /> : null}
            </div>
          </Panel>

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              This round
            </h2>
            <Members circle={c} me={me} />
          </section>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          {c.roundComplete ? (
            <>
              <Notice tone="success">
                <span className="flex items-center gap-2 font-semibold">
                  <Gift className="size-4 text-success" aria-hidden /> Everyone
                  has paid!
                </span>
                <span className="mt-1 block">
                  The pot can go to {nameOf(c, c.nextRecipient)} now. Anyone can
                  release it: the program only ever pays this round&apos;s
                  member.
                </span>
              </Notice>
              <WalletPanel />
              {publicKey ? (
                <ActionBar>
                  <Button
                    size="lg"
                    variant="accent"
                    disabled={busy !== null}
                    onClick={() => void run("payout")}
                  >
                    {busy === "release" ? (
                      <>
                        <Loader2 className="animate-spin" aria-hidden /> Check
                        your wallet…
                      </>
                    ) : (
                      <>
                        <Gift aria-hidden /> Release the pot
                      </>
                    )}
                  </Button>
                </ActionBar>
              ) : null}
            </>
          ) : mobile && installed.length === 0 && !publicKey ? (
            // Phone, outside a wallet app (Telegram's browser, Safari): reopen this page inside the
            // wallet app first (Phantom's browse link works on phones), where "Pay my share" works.
            // Solana Pay is the alternative: the wallet opens with the payment ready.
            <Panel>
              <div className="flex flex-col gap-1">
                <h2 className="text-base font-semibold">
                  Your share:{" "}
                  {formatTokenAmount(
                    BigInt(c.contributionAmount),
                    data.token.kind,
                  )}
                </h2>
                <PayAmountNote base={c.contributionAmount} rate={rate} />
              </div>
              <WalletPanel mobileIntro="To pay, open this page in your wallet app:" />
              {solanaPayUrl ? (
                <>
                  <a
                    href={solanaPayUrl.toString()}
                    className={buttonVariants({
                      size: "lg",
                      variant: "outline",
                    })}
                  >
                    <Smartphone aria-hidden />{" "}
                    {payLabel(c.contributionAmount, data.token.kind)} with
                    Solana Pay
                  </a>
                  <p className="text-sm text-muted-foreground">
                    Solana Pay opens your wallet app with the payment ready to
                    approve. This page and the group (if there is one) update by
                    themselves when it lands.
                  </p>
                </>
              ) : null}
            </Panel>
          ) : (
            <>
              <WalletPanel />
              {publicKey && !mine ? (
                data.redacted ? (
                  <Notice>
                    This is a private circle. Tap &quot;I&apos;m a member: show
                    details&quot; above to pay from this page.
                  </Notice>
                ) : (
                  <Notice tone="error">
                    This wallet isn&apos;t in the circle. Switch to the wallet
                    you joined with.
                  </Notice>
                )
              ) : null}
              {mine?.paid ? (
                <Notice tone="success">
                  <span className="flex items-center gap-3">
                    <PaidTick />
                    <span>
                      <span className="block font-semibold">
                        You&apos;ve paid round {c.currentRound + 1}.
                      </span>
                      Still waiting on:{" "}
                      {c.waitingOn.map((w) => nameOf(c, w)).join(", ")}.
                    </span>
                  </span>
                </Notice>
              ) : null}
              {mine && !mine.paid && data.faucetEnabled && me ? (
                <FaucetButton wallet={me} onDone={() => void refresh()} />
              ) : null}
              {/* On a computer, the QR is the easy way to pay with the phone app. */}
              {solanaPayUrl && !mine?.paid ? (
                <SolanaPayQr url={solanaPayUrl} open={!mobile && !publicKey} />
              ) : null}
              {mine && !mine.paid ? (
                <ActionBar>
                  <Button
                    size="lg"
                    disabled={busy !== null}
                    onClick={() => void run("contribute")}
                  >
                    {busy === "pay" ? (
                      <>
                        <Loader2 className="animate-spin" aria-hidden /> Check
                        your wallet…
                      </>
                    ) : (
                      payLabel(c.contributionAmount, data.token.kind)
                    )}
                  </Button>
                  <PayAmountNote base={c.contributionAmount} rate={rate} />
                </ActionBar>
              ) : null}
            </>
          )}

          {botUsername && data.hasChat ? (
            <a
              href={`https://t.me/${botUsername}`}
              className={buttonVariants({ variant: "ghost" })}
            >
              <Send aria-hidden /> Back to Telegram
            </a>
          ) : null}
        </div>
      </div>
    </TokenProvider>
  );
}
