"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { LayoutDashboard, Loader2, Send, ShieldCheck, UserPlus } from "lucide-react";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { FaucetPanel } from "@/components/kolopot/faucet-panel";
import { InviteCard } from "@/components/kolopot/invite-card";
import { ActionBar, Notice } from "@/components/kolopot/page-shell";
import { PaidTick } from "@/components/kolopot/paid-tick";
import { WalletPanel } from "@/components/kolopot/wallet-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { api, type BuiltTxJson } from "@/lib/client/api";
import { useKolopotTx } from "@/lib/client/use-kolopot-tx";
import { CircleForm, type FormSettings } from "../create/circle-form";
import { GoalFields, type GoalValue } from "./goal-fields";

interface Created {
  circle: string;
  inviteUrl: string;
  name: string;
  members: number;
}

export function StartCircle({ botUsername, cngnEnabled }: { botUsername: string | null; cngnEnabled: boolean }) {
  const { publicKey } = useWallet();
  const send = useKolopotTx();
  const [form, setForm] = useState<FormSettings | null>(null);
  const [goal, setGoal] = useState<GoalValue | undefined>();
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const onFormChange = useCallback((v: FormSettings | null) => setForm(v), []);
  const onGoalChange = useCallback((v: GoalValue | undefined) => setGoal(v), []);

  async function create() {
    if (!form) return;
    setBusy(true);
    const settings = { name: form.name, amount: form.amount.toString(), members: form.members, periodSeconds: form.periodSeconds };
    const token = form.token;
    const run = async () => {
      let ticket = "";
      const { signature } = await send(async (account) => {
        const built = await api<BuiltTxJson & { ticket: string }>("/api/web/circles/build", { account, settings, goal, token });
        ticket = built.ticket;
        return built;
      });
      return api<{ circle: string; inviteUrl: string }>("/api/web/circles/confirm", { signature, ticket });
    };
    const p = run();
    toast.promise(p, {
      loading: "Approve in your wallet, then we create it on Solana…",
      success: "Circle created. Share the invite link.",
      error: (e: Error) => e.message,
    });
    try {
      const r = await p;
      setCreated({ ...r, name: form.name, members: form.members });
    } catch {
      // shown by the toast
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success">
          <span className="flex items-center gap-3">
            <PaidTick />
            <span>
              <span className="block font-semibold">{created.name} is live on Solana.</span>
              Send the invite to your members. Round 1 starts when every seat is taken. As the organiser you don&apos;t
              get a seat automatically: take one if you&apos;re saving too.
            </span>
          </span>
        </Notice>
        <InviteCard name={created.name} inviteUrl={created.inviteUrl} taken={0} total={created.members} />
        <a href={`/c/${created.circle}/join`} className={buttonVariants({ size: "lg" })}>
          <UserPlus aria-hidden /> Take a seat myself
        </a>
        <a href={`/c/${created.circle}`} className={buttonVariants({ size: "lg", variant: "outline" })}>
          <LayoutDashboard aria-hidden /> Open the circle
        </a>
        {botUsername ? (
          <Notice>
            <span className="flex items-start gap-2">
              <Send className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Optional: to get reminders in a Telegram group, add @{botUsername} to the group and send{" "}
                <code className="rounded bg-muted px-1 font-mono text-foreground">/attach {created.circle}</code>
              </span>
            </span>
          </Notice>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Wallet first: on a phone, opening the page in Phantom reloads it, so do that before typing. */}
      <WalletPanel />
      <FaucetPanel />
      <CircleForm onChange={onFormChange} cngnEnabled={cngnEnabled} />
      <GoalFields onChange={onGoalChange} />
      <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          The money will be held by the Kolopot program on Solana, not by you or anyone else. Creating the circle costs a
          small refundable network deposit (about 0.003 SOL), returned when the circle is closed.
        </span>
      </p>
      {publicKey ? (
        <ActionBar>
          <Button size="lg" disabled={busy || !form} onClick={() => void create()}>
            {busy ? (
              <>
                <Loader2 className="animate-spin" aria-hidden /> Check your wallet…
              </>
            ) : (
              "Create the circle"
            )}
          </Button>
        </ActionBar>
      ) : null}
    </div>
  );
}
