"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { Droplets } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/client/api";

type FaucetOk = { explorerUrl: string; solTopUp: boolean };

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/**
 * Devnet only: "Get 100 test USDC" for the given wallet. The server enforces devnet and the
 * 24 h limit. Wallets not linked in Telegram are asked to sign a short message first (it only
 * proves the wallet is theirs; no transaction, no cost).
 */
export function FaucetButton({ wallet, onDone }: { wallet: string; onDone?: () => void }) {
  const { publicKey, signMessage } = useWallet();
  const [busy, setBusy] = useState(false);

  async function run(): Promise<FaucetOk> {
    try {
      return await api<FaucetOk>("/api/faucet", { wallet });
    } catch (e) {
      if (!(e instanceof ApiError) || e.data.reason !== "needs_proof") throw e;
      if (!signMessage || publicKey?.toBase58() !== wallet) {
        throw new Error("Connect this wallet first, then try again.");
      }
      const issuedAt = String(e.data.issuedAt);
      const text = String(e.data.proofMessage);
      let signature: Uint8Array;
      try {
        signature = await signMessage(new TextEncoder().encode(text));
      } catch {
        throw new Error("You cancelled it in your wallet. Nothing was sent.");
      }
      return api<FaucetOk>("/api/faucet", { wallet, proof: { issuedAt, signature: toBase64(signature) } });
    }
  }

  async function claim() {
    setBusy(true);
    const p = run();
    toast.promise(p, {
      loading: "Sending 100 test USDC…",
      success: (r) => ({
        message: r.solTopUp ? "100 test USDC sent, plus a little devnet SOL for fees" : "100 test USDC sent",
        action: { label: "View", onClick: () => window.open(r.explorerUrl, "_blank") },
      }),
      error: (e: Error) => e.message,
    });
    try {
      await p;
      onDone?.();
    } catch {
      // shown by the toast
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button variant="outline" onClick={() => void claim()} disabled={busy}>
      <Droplets /> Get 100 test USDC
    </Button>
  );
}
