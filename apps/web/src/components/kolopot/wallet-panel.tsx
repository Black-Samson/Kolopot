"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import { ExternalLink, Wallet } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { shortWallet } from "@/lib/client/api";

/**
 * Deep links that reopen this page inside the wallet app's own browser (iPhone / Android).
 * Phantom's docs give https://phantom.com/ul/browse/<url>?ref=<ref>, both URL-encoded.
 */
function walletBrowseLinks(): { name: string; url: string }[] {
  const here = encodeURIComponent(window.location.href);
  const ref = encodeURIComponent(window.location.origin);
  return [
    { name: "Phantom", url: `https://phantom.com/ul/browse/${here}?ref=${ref}` },
    { name: "Solflare", url: `https://solflare.com/ul/v1/browse/${here}?ref=${ref}` },
  ];
}

const noSubscribe = () => () => {};
const isMobile = () => /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

/** Is this a phone, and does this browser have Phantom / Solflare built in? */
export function useWalletEnvironment() {
  const { wallets } = useWallet();
  // false on the server, the real answer in the browser (no hydration mismatch).
  const mobile = useSyncExternalStore(noSubscribe, isMobile, () => false);
  const installed = wallets.filter(
    (w) => w.readyState === WalletReadyState.Installed && /phantom|solflare/i.test(w.adapter.name),
  );
  return { mobile, installed };
}

/**
 * Connect / show the connected wallet. Renders nothing heavy: plain buttons. Returning users
 * reconnect without a prompt: the provider has autoConnect on and remembers the last wallet.
 */
export function WalletPanel({
  expected,
  mobileIntro = "Open this page in your wallet app to continue:",
  primary = true,
}: {
  expected?: string | null;
  mobileIntro?: string;
  /** Style the "Open in …" links as the main action (false when something else is). */
  primary?: boolean;
}) {
  const { select, publicKey, connecting, disconnect, wallet } = useWallet();
  const { mobile, installed } = useWalletEnvironment();

  if (publicKey) {
    const address = publicKey.toBase58();
    const wrong = expected && expected !== address;
    return (
      <div className="flex flex-col gap-2 rounded-xl border bg-card p-3">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="flex items-center gap-2">
            <Wallet className="size-4 text-muted-foreground" />
            {wallet?.adapter.name}: <code className="font-mono">{shortWallet(address)}</code>
          </span>
          <Button variant="ghost" size="sm" onClick={() => void disconnect()}>
            Switch
          </Button>
        </div>
        {wrong ? (
          <p className="text-sm text-destructive">
            This isn&apos;t your linked wallet (<code className="font-mono">{shortWallet(expected)}</code>). Switch to
            that wallet in your wallet app.
          </p>
        ) : null}
      </div>
    );
  }

  if (installed.length > 0) {
    return (
      <div className="flex flex-col gap-2">
        {installed.map((w) => (
          <Button key={w.adapter.name} size="lg" disabled={connecting} onClick={() => select(w.adapter.name)}>
            {/* Wallet icons are data: URIs from the wallet itself; next/image adds nothing here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={w.adapter.icon} alt="" className="size-5" />
            {connecting ? "Connecting…" : `Connect ${w.adapter.name}`}
          </Button>
        ))}
      </div>
    );
  }

  if (mobile) {
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">{mobileIntro}</p>
        {walletBrowseLinks().map((l, i) => (
          // Phantom first and solid; Solflare as the alternative.
          <a key={l.name} href={l.url} className={buttonVariants({ size: "lg", variant: primary && i === 0 ? "default" : "outline" })}>
            Open in {l.name} <ExternalLink />
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm text-muted-foreground shadow-xs">
      <p>
        <span className="block font-heading text-base font-semibold text-foreground">Connect a wallet</span>
        No Solana wallet found in this browser. Install Phantom or Solflare, then reload this page.
      </p>
      <div className="flex flex-wrap gap-2">
        <a href="https://phantom.com/download" target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
          Get Phantom
        </a>
        <a href="https://solflare.com/download" target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
          Get Solflare
        </a>
      </div>
    </div>
  );
}
