"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { CheckCircle2, Send, UserPlus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Money, RateNote } from "@/components/kolopot/money";
import { periodText } from "@/components/kolopot/members";
import { Notice } from "@/components/kolopot/page-shell";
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
      loading: "Creating your circle…",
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
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="size-4 text-success" /> {name} is ready.
          </span>
          <span className="mt-1 block">
            I&apos;ve posted it in your group. Members send /join to take a seat. As the organiser you don&apos;t get a
            seat automatically: join too if you&apos;re saving with them.
          </span>
        </Notice>
        <a href={`/c/${created.circle}/join`} className={buttonVariants({ size: "lg" })}>
          <UserPlus /> Take a seat myself
        </a>
        {botUsername ? (
          <a href={`https://t.me/${botUsername}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
            <Send /> Go back to Telegram
          </a>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Wallet first: on a phone, opening the page in Phantom reloads it, so do that before typing. */}
      <WalletPanel expected={wallet} />
      {preset ? (
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-4">
          <p className="text-lg font-semibold">{preset.name}</p>
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Each member puts in, {periodText(preset.periodSeconds)}</span>
            <Money base={preset.amount.toString()} rate={rate} />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">
              {preset.members} members, {preset.members} rounds. Each round one member gets the pot
            </span>
            <Money base={(preset.amount * BigInt(preset.members)).toString()} rate={rate} />
          </div>
          <RateNote rate={rate} />
        </div>
      ) : (
        <CircleForm onChange={onFormChange} />
      )}
      <p className="text-sm text-muted-foreground">
        The money will be held by the Kolopot program on Solana, not by you or anyone else. Creating the circle costs a
        small refundable network deposit (about 0.003 SOL), returned when the circle is closed.
      </p>
      {publicKey ? (
        <Button size="lg" disabled={busy || !chosen || publicKey.toBase58() !== wallet} onClick={() => void create()}>
          {busy ? "Check your wallet…" : "Create the circle"}
        </Button>
      ) : null}
    </div>
  );
}
