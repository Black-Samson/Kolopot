"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import { createQR, encodeURL, findReference, FindReferenceError } from "@solana/pay";
import { Keypair } from "@solana/web3.js";
import { QrCode } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";

/**
 * A Solana Pay transaction request for paying a share: the wallet fetches the transaction
 * from /api/pay/[circle]. A random reference key (one per page view) goes into the
 * transaction, so this page can spot the payment on-chain and call onPaid. The server watches
 * the same key too, so the group is told even if this page is closed.
 */
export function useSolanaPayRequest(circle: string, enabled: boolean, onPaid: (signature: string) => void): URL | null {
  const { connection } = useConnection();
  const reference = useMemo(() => Keypair.generate().publicKey, []);
  const url = useMemo(() => {
    if (typeof window === "undefined") return null;
    const link = new URL(`/api/pay/${circle}`, window.location.origin);
    link.searchParams.set("reference", reference.toBase58());
    return encodeURL({ link, label: "Kolopot" });
  }, [circle, reference]);

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const id = setInterval(async () => {
      try {
        const found = await findReference(connection, reference, { finality: "confirmed" });
        if (!stopped) {
          stopped = true;
          clearInterval(id);
          onPaid(found.signature);
        }
      } catch (e) {
        if (!(e instanceof FindReferenceError)) console.error(e);
      }
    }, 3000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [connection, reference, enabled, onPaid]);

  return url;
}

/** QR code of a Solana Pay URL, in a collapsible box (open by default on computers). */
export function SolanaPayQr({ url, open }: { url: URL; open?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!box.current) return;
    // Black on white scans most reliably in any theme.
    const qr = createQR(url, 220, "white", "black");
    box.current.innerHTML = "";
    qr.append(box.current);
  }, [url]);

  return (
    <details className="rounded-xl border bg-card p-3" open={open}>
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <QrCode className="size-4" /> Pay with your phone (Solana Pay QR)
      </summary>
      <div className="mt-3 flex flex-col items-center gap-3">
        <div ref={box} className="overflow-hidden rounded-lg" />
        <p className="text-center text-xs text-muted-foreground">
          Scan with your phone&apos;s camera or Phantom&apos;s scanner, then approve. No need to connect first. This page
          and the group update by themselves when the payment lands.
        </p>
      </div>
    </details>
  );
}
