"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import bs58 from "bs58";
import { CheckCircle2, Send } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FaucetButton } from "@/components/kolopot/faucet-button";
import { Notice } from "@/components/kolopot/page-shell";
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
    toast.promise(p, { loading: "Linking your wallet…", success: "Wallet linked", error: (e: Error) => e.message });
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
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="size-4 text-success" /> Your wallet is linked to Telegram.
          </span>
          <span className="mt-1 block">Go back to your group and use /join to take a seat, or /pay when it&apos;s time.</span>
        </Notice>
        {botUsername ? (
          <a href={`https://t.me/${botUsername}`} className={buttonVariants({ size: "lg" })}>
            <Send /> Go back to Telegram
          </a>
        ) : null}
        {faucet ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">Trying Kolopot on devnet? Get free test tokens (no real value):</p>
            <FaucetButton wallet={linked} />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground">
        This connects your Solana wallet to your Telegram account, so the bot knows who paid. You&apos;ll sign a short
        message: it&apos;s free and doesn&apos;t move any money.
      </p>
      <WalletPanel />
      {publicKey ? (
        signMessage ? (
          <Button size="lg" onClick={() => void link()} disabled={busy}>
            {busy ? "Check your wallet…" : "Sign to link this wallet"}
          </Button>
        ) : (
          <Notice tone="error">This wallet can&apos;t sign messages. Please use Phantom or Solflare.</Notice>
        )
      ) : null}
    </div>
  );
}
