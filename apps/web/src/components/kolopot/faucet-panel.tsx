"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { FaucetButton } from "./faucet-button";

/** "Need test money?" with the faucet button, only on devnet deployments with a faucet and a connected wallet. */
export function FaucetPanel() {
  const { publicKey } = useWallet();
  const [state, setState] = useState({ enabled: false, cngn: false });
  useEffect(() => {
    api<{ enabled: boolean; cngn?: boolean }>("/api/faucet").then(
      (r) => setState({ enabled: r.enabled, cngn: r.cngn ?? false }),
      () => setState({ enabled: false, cngn: false }),
    );
  }, []);
  if (!state.enabled || !publicKey) return null;
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed p-4 text-sm">
      <p className="text-muted-foreground">
        This is a devnet test version: the money isn&apos;t real. Get free test USDC{state.cngn ? ", test cNGN for naira circles," : ""}{" "}
        and a little test SOL for network fees, once a day.
      </p>
      <FaucetButton wallet={publicKey.toBase58()} />
    </div>
  );
}
