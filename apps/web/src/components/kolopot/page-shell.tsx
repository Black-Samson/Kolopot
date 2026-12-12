import { HandCoins } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { CurrencyPicker } from "./currency-picker";
import { SolanaProviders } from "./providers";

/** The Kolopot wordmark: a small green tile with the coins-in-hand mark. */
export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2 font-heading text-base font-semibold text-foreground", className)}>
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <HandCoins className="size-4.5" aria-hidden />
      </span>
      Kolopot
    </span>
  );
}

/**
 * Mobile-first single-column page with the wallet providers. Opened from Telegram on a phone:
 * 16px sides, the safe areas respected, and room at the bottom for a sticky action bar.
 */
export function PageShell({ title, subtitle, children }: { title?: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <SolanaProviders>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <header className="flex flex-col gap-4 pb-1">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" aria-label="Kolopot home">
              <Brand />
            </Link>
            <CurrencyPicker />
          </div>
          {title ? (
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-bold">{title}</h1>
              {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
            </div>
          ) : null}
        </header>
        {children}
      </main>
    </SolanaProviders>
  );
}

/** A plain-English message block. Success and error carry an icon in the caller, never colour alone. */
export function Notice({ tone = "muted", children }: { tone?: "muted" | "error" | "success"; children: ReactNode }) {
  const cls =
    tone === "error"
      ? "border-destructive/40 bg-destructive/5 text-foreground"
      : tone === "success"
        ? "border-success/40 bg-success/10 text-foreground"
        : "bg-card text-muted-foreground";
  return (
    <div role={tone === "error" ? "alert" : undefined} className={cn("rounded-xl border p-4 text-sm leading-relaxed", cls)}>
      {children}
    </div>
  );
}

/** Rounded white card (raised dark card in dark mode) with 20px padding. */
export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("flex flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-xs", className)}>{children}</section>;
}

/**
 * The page's main action, kept in reach of the thumb: sticks to the bottom of the screen and
 * clears the iPhone home bar. Put at most one primary button in it.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}
