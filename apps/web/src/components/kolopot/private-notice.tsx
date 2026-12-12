"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { EyeOff, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client/api";
import { unlockMessage } from "@/lib/unlock-message";

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

/**
 * Private circle banner. Honest about what "private" means here: the page hides names and
 * wallets from people outside the circle, but payments are still public on Solana.
 * Members unlock details by signing a short message (no transaction, no cost).
 */
export function PrivateNotice({ circle, redacted, onUnlocked }: { circle: string; redacted: boolean; onUnlocked?: () => void }) {
  const { publicKey, signMessage } = useWallet();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function unlock() {
    if (!publicKey || !signMessage) return;
    setBusy(true);
    const run = async () => {
      const wallet = publicKey.toBase58();
      const issuedAt = new Date().toISOString();
      let signature: Uint8Array;
      try {
        signature = await signMessage(new TextEncoder().encode(unlockMessage(circle, wallet, issuedAt)));
      } catch {
        throw new Error("You cancelled it in your wallet. Nothing changed.");
      }
      await api(`/api/circles/${circle}/unlock`, { wallet, issuedAt, signature: toBase64(signature) });
    };
    const p = run();
    toast.promise(p, { loading: "Approve the message in your wallet…", success: "Member details shown on this device for 24 hours.", error: (e: Error) => e.message });
    try {
      await p;
      onUnlocked?.();
      router.refresh();
    } catch {
      // shown by the toast
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm">
      <p className="flex items-start gap-2 font-semibold">
        {redacted ? <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden /> : <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />}
        {redacted ? "Private circle: names and wallets are hidden" : "Private circle: you're seeing member details"}
      </p>
      <p className="leading-relaxed text-muted-foreground">
        This page only shows who&apos;s in the circle to its members. Payments are still public on Solana: anyone with the
        circle&apos;s address can look up its wallets on-chain. True on-chain privacy is on our roadmap.
      </p>
      {redacted ? (
        publicKey && signMessage ? (
          <Button variant="outline" disabled={busy} onClick={() => void unlock()}>
            I&apos;m a member: show details
          </Button>
        ) : (
          <p className="text-xs text-muted-foreground">Members: connect your wallet on the Pay or Join page to see details.</p>
        )
      ) : null}
    </section>
  );
}
