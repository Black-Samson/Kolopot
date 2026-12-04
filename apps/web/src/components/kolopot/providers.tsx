"use client";

import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import type { WalletError } from "@solana/wallet-adapter-base";
import { useCallback, type ReactNode } from "react";
import { toast } from "sonner";

const ENDPOINT = process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

/**
 * Solana connection + wallet adapter. `wallets` is empty on purpose: Phantom and Solflare
 * register themselves through the Wallet Standard, in the desktop extension and in their
 * in-app mobile browsers.
 */
export function SolanaProviders({ children }: { children: ReactNode }) {
  const onError = useCallback((e: WalletError) => {
    // "User rejected" is a normal choice, not an error worth shouting about.
    if (/reject|cancel/i.test(e.message)) return;
    toast.error("Your wallet couldn't connect. Please try again.");
    console.error(e);
  }, []);
  return (
    <ConnectionProvider endpoint={ENDPOINT} config={{ commitment: "confirmed" }}>
      <WalletProvider wallets={[]} autoConnect onError={onError}>
        {children}
      </WalletProvider>
    </ConnectionProvider>
  );
}
