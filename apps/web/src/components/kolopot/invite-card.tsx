"use client";

import { createQR } from "@solana/pay";
import { Check, Copy, Send, Share2 } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** WhatsApp, Telegram and X share links for the invite (all open in a new tab or the app). */
function shareLinks(url: string, text: string) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  return [
    { name: "WhatsApp", href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${u}&text=${t}` },
    { name: "X", href: `https://x.com/intent/post?text=${t}&url=${u}` },
  ];
}

const noSubscribe = () => () => {};
const hasNativeShare = () => typeof navigator.share === "function";

/** One dot per seat: filled = taken. Reads like the seat row on a printed Ajo card. */
export function SeatDots({ taken, total, onPrimary = false }: { taken: number; total: number; onPrimary?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="img" aria-label={`${taken} of ${total} seats taken`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "size-3 rounded-full border",
            onPrimary
              ? i < taken
                ? "border-primary-foreground bg-primary-foreground"
                : "border-primary-foreground/60"
              : i < taken
                ? "border-primary bg-primary"
                : "border-muted-foreground/40",
          )}
        />
      ))}
    </div>
  );
}

/**
 * The public invite: name, seats, QR and share buttons. Anyone with the link can connect a
 * wallet and take a seat; nothing else is needed (no Telegram, no account).
 */
export function InviteCard({
  name,
  inviteUrl,
  taken,
  total,
  children,
}: {
  name: string;
  inviteUrl: string;
  taken: number;
  total: number;
  children?: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  // false on the server, the real answer in the browser (no hydration mismatch).
  const canShare = useSyncExternalStore(noSubscribe, hasNativeShare, () => false);
  const text = `Join "${name}" on Kolopot: a savings circle where the pot is held on Solana, not by a collector.`;

  useEffect(() => {
    if (!box.current) return;
    // Black on white scans most reliably in any theme.
    const qr = createQR(inviteUrl, 200, "white", "black");
    box.current.innerHTML = "";
    qr.append(box.current);
  }, [inviteUrl]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success("Invite link copied.");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: name, text, url: inviteUrl });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  }

  return (
    <section className="flex flex-col overflow-hidden rounded-2xl border-2 border-primary/40 bg-card shadow-xs">
      <div className="flex flex-col gap-3 bg-primary px-5 py-5 text-primary-foreground">
        <p className="text-sm opacity-90">You&apos;re invited to save with</p>
        <p className="font-heading text-3xl font-bold leading-tight break-words">{name}</p>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="opacity-90">
            {taken} of {total} seats taken
          </span>
          <SeatDots taken={taken} total={total} onPrimary />
        </div>
      </div>
      {/* Perforation between the stub and the body, like a tear-off card. */}
      <div aria-hidden className="mx-5 border-t-2 border-dashed border-border" />
      <div className="flex flex-col items-center gap-4 p-5">
        <div ref={box} className="overflow-hidden rounded-lg bg-white p-1" />
        <p className="w-full truncate rounded-lg bg-muted px-3 py-2 text-center font-mono text-xs text-muted-foreground" title={inviteUrl}>
          {inviteUrl}
        </p>
        {children}
        <div className="flex w-full flex-col gap-2">
          {canShare ? (
            <Button size="lg" onClick={() => void share()}>
              <Share2 aria-hidden /> Share invite
            </Button>
          ) : null}
          <Button size="lg" variant={canShare ? "outline" : "default"} onClick={() => void copy()}>
            {copied ? <Check aria-hidden /> : <Copy aria-hidden />} {copied ? "Copied" : "Copy invite link"}
          </Button>
          <div className="grid grid-cols-3 gap-2">
            {shareLinks(inviteUrl, text).map((l) => (
              <a
                key={l.name}
                href={l.href}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline", size: "lg" })}
              >
                {l.name === "Telegram" ? <Send aria-hidden /> : null}
                {l.name}
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
