"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { FaucetButton } from "./faucet-button";

/** "Need test money?" with the faucet button, only on devnet deployments with a faucet and a connected wallet. */
export function FaucetPanel() {
  const { publicKey } = useWallet();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    api<{ enabled: boolean }>("/api/faucet").then((r) => setEnabled(r.enabled), () => setEnabled(false));
  }, []);
  if (!enabled || !publicKey) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed p-4 text-sm">
      <p className="text-muted-foreground">
        This is a devnet test version: the money isn&apos;t real. Get free test USDC (and a little test SOL for network
        fees) once a day.
      </p>
      <FaucetButton wallet={publicKey.toBase58()} />
    </div>
  );
}
