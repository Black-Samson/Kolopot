"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { LayoutDashboard, Loader2, Send, Wallet } from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { GoalProgress } from "@/components/kolopot/goal-progress";
import {
  Members,
  periodText,
  TestTokenNote,
} from "@/components/kolopot/members";
import {
  Money,
  NairaFirst,
  PegLine,
  RateNote,
  TokenProvider,
} from "@/components/kolopot/money";
import { ActionBar, Notice, Panel } from "@/components/kolopot/page-shell";
import { PaidTick } from "@/components/kolopot/paid-tick";
import { PrivateNotice } from "@/components/kolopot/private-notice";
import { Badge } from "@/components/ui/badge";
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
  if (!data)
    return (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading the
        circle…
      </p>
    );
  const { circle: c, rate } = data;
  const me = publicKey?.toBase58() ?? null;
  const mySeat = c.members.find((m) => m.wallet === me);

  async function join() {
    setBusy(true);
    const run = async () => {
      const { signature } = await send((account) =>
        api<BuiltTxJson>("/api/tx/build", {
          kind: "join",
          account,
          circle: address,
        }),
      );
      // Tell the group (the server re-reads the transaction from the chain). Don't fail the join if this hiccups.
      await api("/api/tx/confirmed", { signature }).catch((e: unknown) =>
        console.error(e),
      );
    };
    const p = run();
    toast.promise(p, {
      loading: "Approve in your wallet, then we save your seat on Solana…",
      success: "You're in!",
      error: (e: Error) => e.message,
    });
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
    <TokenProvider kind={data.token.kind}>
      {/* Phones: one column. Computers: the circle on the left, taking a seat on the right. */}
      <div className="flex flex-1 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-8">
        <div className="flex flex-col gap-4">
          {data.isPrivate ? (
            <PrivateNotice
              circle={address}
              redacted={data.redacted}
              onUnlocked={() => void refresh()}
            />
          ) : null}
          {/* Pot card: what you get when it's your turn, ₦ big first, USDC under it. */}
          <Panel>
            <div className="flex items-center justify-between gap-3">
              <p className="truncate font-heading text-lg font-semibold">
                {data.name ?? "Savings circle"}
              </p>
              <Badge
                variant={c.status === "open" ? "warning" : "secondary"}
                className="shrink-0"
              >
                {c.members.length} of {c.maxMembers} seats
              </Badge>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-sm text-muted-foreground">
                When it&apos;s your turn, you get the pot
              </span>
              <NairaFirst base={c.potSize} rate={rate} />
            </div>
            <p className="text-sm text-muted-foreground">
              You&apos;ll put in{" "}
              <Money inline base={c.contributionAmount} rate={rate} />{" "}
              {periodText(c.periodSeconds)}.
            </p>
            <div className="flex flex-col gap-1.5 border-t pt-3">
              {data.token.kind === "cngn" ? (
                <PegLine peg={data.peg} />
              ) : (
                <RateNote rate={rate} />
              )}
              {data.testToken ? <TestTokenNote kind={data.token.kind} /> : null}
            </div>
          </Panel>

          <GoalProgress goal={data.goal} circle={c} />

          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-muted-foreground">
              Turn order
            </h2>
            <Members circle={c} me={me} />
            <p className="text-xs text-muted-foreground">
              Turns go in the order people join.
            </p>
          </section>
        </div>

        <div className="flex flex-col gap-4 lg:sticky lg:top-24">
          {mySeat ? (
            <>
              <Notice tone="success">
                <span className="flex items-center gap-3">
                  <PaidTick />
                  <span>
                    <span className="block font-semibold">
                      You have seat {mySeat.slot + 1}.
                    </span>
                    {c.status === "open"
                      ? data.hasChat
                        ? "Payments start once every seat is taken. The bot will tell the group."
                        : "Payments start once every seat is taken. Check back on the circle's page."
                      : data.hasChat
                        ? "The circle has started. Use /pay in the group, or pay here."
                        : "The circle has started. Pay your share here."}
                  </span>
                </span>
              </Notice>
              {c.status === "active" ? (
                <a
                  href={`/c/${address}/pay`}
                  className={buttonVariants({ size: "lg" })}
                >
                  <Wallet aria-hidden /> Pay my share
                </a>
              ) : null}
              <a
                href={`/c/${address}`}
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                <LayoutDashboard aria-hidden /> Open the circle
              </a>
              {botUsername && data.hasChat ? (
                <a
                  href={`https://t.me/${botUsername}`}
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  <Send aria-hidden /> Go back to Telegram
                </a>
              ) : null}
            </>
          ) : c.status !== "open" ? (
            <Notice>
              {c.status === "completed"
                ? "This circle has finished."
                : "This circle is full and has started."}
            </Notice>
          ) : (
            <>
              <WalletPanel />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Joining is free apart from a tiny network fee. It also sets up
                your {data.token.kind === "cngn" ? "cNGN" : "USDC"} account so
                you can pay and be paid.
              </p>
              {publicKey ? (
                <ActionBar>
                  <Button size="lg" disabled={busy} onClick={() => void join()}>
                    {busy ? (
                      <>
                        <Loader2 className="animate-spin" aria-hidden /> Check
                        your wallet…
                      </>
                    ) : (
                      `Take seat ${c.members.length + 1}`
                    )}
                  </Button>
                </ActionBar>
              ) : null}
            </>
          )}
        </div>
      </div>
    </TokenProvider>
  );
}
