"use client";

import { Droplets } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client/api";

/** Devnet only: "Get 100 test USDC" for the given wallet. The server enforces devnet + 24 h limit. */
export function FaucetButton({ wallet, onDone }: { wallet: string; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  async function claim() {
    setBusy(true);
    const p = api<{ explorerUrl: string; solTopUp: boolean }>("/api/faucet", { wallet });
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
