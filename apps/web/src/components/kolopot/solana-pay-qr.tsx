"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import { createQR, encodeURL, findReference, FindReferenceError } from "@solana/pay";
import { Keypair } from "@solana/web3.js";
import { QrCode, Smartphone } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { buttonVariants } from "@/components/ui/button";

/**
 * Solana Pay: a QR code (scan with Phantom / Solflare on a phone) and a solana: link. The
 * wallet fetches the transaction from /api/pay/[circle]. A random reference key is added to
 * the transaction so this page can spot the payment on-chain and report it.
 */
export function SolanaPayQr({ circle, onPaid }: { circle: string; onPaid: (signature: string) => void }) {
  const { connection } = useConnection();
  const box = useRef<HTMLDivElement>(null);
  const reference = useMemo(() => Keypair.generate().publicKey, []);
  const url = useMemo(() => {
    if (typeof window === "undefined") return null;
    const link = new URL(`/api/pay/${circle}`, window.location.origin);
    link.searchParams.set("reference", reference.toBase58());
    return encodeURL({ link, label: "Kolopot" });
  }, [circle, reference]);

  useEffect(() => {
    if (!url || !box.current) return;
    // Black on white scans most reliably in any theme.
    const qr = createQR(url, 220, "white", "black");
    box.current.innerHTML = "";
    qr.append(box.current);
  }, [url]);

  // Watch for a transaction that carries our reference.
  useEffect(() => {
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
  }, [connection, reference, onPaid]);

  if (!url) return null;
  return (
    <details className="rounded-xl border bg-card p-3">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <QrCode className="size-4" /> Pay from another device (Solana Pay)
      </summary>
      <div className="mt-3 flex flex-col items-center gap-3">
        <div ref={box} className="overflow-hidden rounded-lg" />
        <p className="text-center text-xs text-muted-foreground">
          Scan with Phantom or Solflare on your phone. This page updates by itself when the payment lands.
        </p>
        <a href={url.toString()} className={buttonVariants({ variant: "outline" })}>
          <Smartphone /> Open in my wallet app
        </a>
      </div>
    </details>
  );
}
