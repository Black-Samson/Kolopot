"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { Loader2, Send, ShieldCheck, UserPlus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Money, NairaFirst, RateNote } from "@/components/kolopot/money";
import { periodText } from "@/components/kolopot/members";
import { ActionBar, Notice, Panel } from "@/components/kolopot/page-shell";
import { PaidTick } from "@/components/kolopot/paid-tick";
import { WalletPanel } from "@/components/kolopot/wallet-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { api, type BuiltTxJson, type RateJson } from "@/lib/client/api";
import { useKolopotTx } from "@/lib/client/use-kolopot-tx";
import { CircleForm, type FormSettings } from "./circle-form";

export function CreateCircle({ botUsername }: { botUsername: string | null }) {
  const params = useSearchParams();
  const { publicKey } = useWallet();
  const send = useKolopotTx();
  const [rate, setRate] = useState<RateJson | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ circle: string; joinUrl: string } | null>(null);

  useEffect(() => {
    api<{ rate: RateJson | null }>("/api/rates").then((r) => setRate(r.rate), () => setRate(null));
  }, []);

  const [form, setForm] = useState<FormSettings | null>(null);
  const onFormChange = useCallback((v: FormSettings | null) => setForm(v), []);

  const wallet = params.get("wallet");
  if (!wallet || !params.get("sig")) {
    return <Notice tone="error">This link is incomplete. Send /newcircle in your group again.</Notice>;
  }
  // Typed shortcut (/newcircle Friends 10 5 weekly): the settings are fixed in the signed link.
  // Plain /newcircle: the admin fills in the form below.
  const isPreset = params.has("name");
  const presetAmount = params.get("amount") ?? "";
  const preset: FormSettings | null =
    isPreset && /^\d+$/.test(presetAmount)
      ? {
          name: params.get("name") ?? "",
          amount: BigInt(presetAmount),
          members: Number(params.get("members")),
          token: "usdc",
          periodSeconds: Number(params.get("period")),
        }
      : null;
  if (isPreset && (!preset || !preset.members || !preset.periodSeconds)) {
    return <Notice tone="error">This link is incomplete. Send /newcircle in your group again.</Notice>;
  }
  const chosen = preset ?? form;
  const name = chosen?.name ?? "";
  // The whole signed query goes back to the server, which checks the signature.
  const link = params.toString();
  // Form settings travel separately (the server validates them); preset ones are in the link.
  const settings =
    !preset && form
      ? { name: form.name, amount: form.amount.toString(), members: form.members, periodSeconds: form.periodSeconds }
      : undefined;

  async function create() {
    setBusy(true);
    const run = async () => {
      const { signature } = await send((account) => api<BuiltTxJson>("/api/tx/build", { kind: "create", account, link, settings }));
      return api<{ circle: string; joinUrl: string }>("/api/circles/confirm", { signature, link, settings });
    };
    const p = run();
    toast.promise(p, {
      loading: "Approve in your wallet, then we create it on Solana…",
      success: "Circle created. Your group has been told.",
      error: (e: Error) => e.message,
    });
    try {
      setCreated(await p);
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
              <span className="block font-semibold">{name} is ready.</span>
              I&apos;ve posted it in your group. Members send /join to take a seat. As the organiser you don&apos;t get a
              seat automatically: join too if you&apos;re saving with them.
            </span>
          </span>
        </Notice>
        <a href={`/c/${created.circle}/join`} className={buttonVariants({ size: "lg" })}>
          <UserPlus aria-hidden /> Take a seat myself
        </a>
        {botUsername ? (
          <a href={`https://t.me/${botUsername}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
            <Send aria-hidden /> Go back to Telegram
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Wallet first: on a phone, opening the page in Phantom reloads it, so do that before typing. */}
      <WalletPanel expected={wallet} />
      {preset ? (
        <Panel>
          <p className="font-heading text-lg font-semibold">{preset.name}</p>
          <div className="flex flex-col gap-2">
            <span className="text-sm text-muted-foreground">
              Pot each round: {preset.members} members, {preset.members} rounds. Each round one member gets it
            </span>
            <NairaFirst base={(preset.amount * BigInt(preset.members)).toString()} rate={rate} size="lg" />
          </div>
          <p className="text-sm text-muted-foreground">
            Each member puts in <Money inline base={preset.amount.toString()} rate={rate} /> {periodText(preset.periodSeconds)}.
          </p>
          <div className="border-t pt-3">
            <RateNote rate={rate} />
          </div>
        </Panel>
      ) : (
        <CircleForm onChange={onFormChange} />
      )}
      <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          The money will be held by the Kolopot program on Solana, not by you or anyone else. Creating the circle costs a
          small refundable network deposit (about 0.003 SOL), returned when the circle is closed.
        </span>
      </p>
      {publicKey ? (
        <ActionBar>
          <Button size="lg" disabled={busy || !chosen || publicKey.toBase58() !== wallet} onClick={() => void create()}>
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
