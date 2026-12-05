"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { Loader2, MessageCircle, Send, ShieldCheck, Signature } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FaucetButton } from "@/components/kolopot/faucet-button";
import { ActionBar, Notice, Panel } from "@/components/kolopot/page-shell";
import { PaidTick } from "@/components/kolopot/paid-tick";
import { WalletPanel } from "@/components/kolopot/wallet-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/client/api";

export function LinkWallet({ botUsername }: { botUsername: string | null }) {
  const nonce = useSearchParams().get("nonce");
  const { publicKey, signMessage } = useWallet();
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState<string | null>(null);
  const [faucet, setFaucet] = useState(false);

  useEffect(() => {
    api<{ enabled: boolean }>("/api/faucet").then((r) => setFaucet(r.enabled), () => setFaucet(false));
  }, []);

  if (!nonce) return <Notice tone="error">This link is incomplete. Send /start to the Kolopot bot to get a new one.</Notice>;

  async function link() {
    if (!publicKey || !signMessage || !nonce) return;
    setBusy(true);
    const run = async () => {
      const { message } = await api<{ message: string }>(`/api/link?nonce=${encodeURIComponent(nonce)}`);
      let signature: Uint8Array;
      try {
        signature = await signMessage(new TextEncoder().encode(message));
      } catch {
        throw new Error("You cancelled it in your wallet. Nothing was linked.");
      }
      return api<{ wallet: string }>("/api/link", { nonce, wallet: publicKey.toBase58(), signature: bs58.encode(signature) });
    };
    const p = run();
    toast.promise(p, { loading: "Approve in your wallet, then we link it…", success: "Wallet linked", error: (e: Error) => e.message });
    try {
      setLinked((await p).wallet);
    } catch {
      // shown by the toast
    } finally {
      setBusy(false);
    }
  }

  if (linked) {
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success">
          <span className="flex items-center gap-3">
            <PaidTick />
            <span>
              <span className="block font-semibold">Your wallet is linked to Telegram.</span>
              Go back to your group and use /join to take a seat, or /pay when it&apos;s time.
            </span>
          </span>
        </Notice>
        {botUsername ? (
          <a href={`https://t.me/${botUsername}`} className={buttonVariants({ size: "lg" })}>
            <Send aria-hidden /> Go back to Telegram
          </a>
        ) : null}
        {faucet ? (
          <Panel className="gap-3">
            <p className="text-sm text-muted-foreground">Trying Kolopot on devnet? Get free test tokens (no real value):</p>
            <FaucetButton wallet={linked} />
          </Panel>
        ) : null}
      </div>
    );
  }

  const points = [
    { Icon: MessageCircle, text: "The bot learns which wallet is yours, so it can tell the group who has paid." },
    { Icon: Signature, text: "You sign a short message. It's free and doesn't move any money." },
    { Icon: ShieldCheck, text: "Your wallet stays yours: Kolopot never sees your secret phrase." },
  ];

  return (
    <div className="flex flex-1 flex-col gap-4">
      <Panel className="gap-3">
        <ul className="flex flex-col gap-3">
          {points.map(({ Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-sm leading-relaxed">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="size-4.5" aria-hidden />
              </span>
              <span className="pt-1.5">{text}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <WalletPanel />
      {publicKey && !signMessage ? (
        <Notice tone="error">This wallet can&apos;t sign messages. Please use Phantom or Solflare.</Notice>
      ) : null}
      {publicKey && signMessage ? (
        <ActionBar>
          <Button size="lg" onClick={() => void link()} disabled={busy}>
            {busy ? (
              <>
                <Loader2 className="animate-spin" aria-hidden /> Check your wallet…
              </>
            ) : (
              "Sign to link this wallet"
            )}
          </Button>
          <p className="text-center text-xs text-muted-foreground">Free. No money moves.</p>
        </ActionBar>
      ) : null}
    </div>
  );
}
