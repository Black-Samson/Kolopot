"use client";

import { cngnFaceNaira, formatNgn, formatRateAsOf, formatTokenAmount, formatUsdcWithUnit } from "@kolopot/core/format";
import { createContext, useContext, type ReactNode } from "react";
import type { PegJson, RateJson } from "@/lib/client/api";
import { currencySymbol, fmt, toDisplay, useDisplayCurrency, type DisplayCurrency } from "@/lib/client/currency";
import { cn } from "@/lib/utils";

// Amounts are USDC on-chain. Alongside, we show the value in the visitor's chosen currency
// (₦ by default) at CoinGecko's rate. Without a rate we say it's unavailable: never a guess.

// Which token the amounts on this page are in. USDC unless a naira (cNGN) circle says so.
const TokenCtx = createContext<"usdc" | "cngn">("usdc");

export function TokenProvider({ kind, children }: { kind: "usdc" | "cngn"; children: ReactNode }) {
  return <TokenCtx.Provider value={kind}>{children}</TokenCtx.Provider>;
}

export const useTokenKind = () => useContext(TokenCtx);

function useFiat(rate: RateJson | null) {
  const want = useDisplayCurrency();
  return (base: bigint) => (rate ? toDisplay(base, rate, want) : null);
}

/** "10.00 USDC" with "≈ ₦13,555.20" under it, or a clear "value unavailable". */
export function Money({ base, rate, big = false, inline = false }: { base: string; rate: RateJson | null; big?: boolean; inline?: boolean }) {
  const amount = BigInt(base);
  const kind = useTokenKind();
  const fiat = useFiat(rate)(amount);
  if (kind === "cngn") {
    // Naira circle: the amount IS naira (1 cNGN = ₦1 face value).
    if (inline) return <span className="font-semibold text-foreground tabular-nums">{formatNgn(cngnFaceNaira(amount))} in cNGN</span>;
    return (
      <span className="flex flex-col">
        <span className={cn("tabular-nums", big ? "font-heading text-3xl font-bold tracking-tight" : "font-semibold")}>
          {formatNgn(cngnFaceNaira(amount))}
        </span>
        <span className="text-sm text-muted-foreground tabular-nums">{formatTokenAmount(amount, "cngn")}</span>
      </span>
    );
  }
  if (inline) {
    return (
      <span className="font-semibold text-foreground tabular-nums">
        {formatUsdcWithUnit(amount)}
        {fiat ? ` (≈ ${fmt(fiat.value, fiat.code)})` : ""}
      </span>
    );
  }
  return (
    <span className="flex flex-col">
      <span className={cn("tabular-nums", big ? "font-heading text-3xl font-bold tracking-tight" : "font-semibold")}>
        {formatUsdcWithUnit(amount)}
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">
        {fiat ? `≈ ${fmt(fiat.value, fiat.code)}` : "Local value unavailable right now"}
      </span>
    </span>
  );
}

/**
 * Local currency first, big (₦ by default); the exact USDC underneath. For pot cards and
 * headline amounts. Without a rate, USDC moves up and the line under it says it's unavailable.
 */
export function NairaFirst({ base, rate, size = "xl" }: { base: string; rate: RateJson | null; size?: "xl" | "lg" | "md" }) {
  const amount = BigInt(base);
  const kind = useTokenKind();
  const fiat = useFiat(rate)(amount);
  const big = cn(
    "font-heading font-bold tracking-tight tabular-nums leading-none",
    size === "xl" ? "text-[2.5rem]" : size === "lg" ? "text-3xl" : "text-xl",
  );
  if (kind === "cngn") {
    return (
      <span className="flex flex-col gap-1.5">
        <span className={big}>{formatNgn(cngnFaceNaira(amount))}</span>
        <span className="text-sm font-medium text-muted-foreground tabular-nums">{formatTokenAmount(amount, "cngn")}</span>
      </span>
    );
  }
  if (!fiat) {
    return (
      <span className="flex flex-col gap-1.5">
        <span className={big}>{formatUsdcWithUnit(amount)}</span>
        <span className="text-sm text-muted-foreground">Local value unavailable right now</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1.5">
      <span className={big}>
        <span className="sr-only">About </span>
        {fmt(fiat.value, fiat.code)}
      </span>
      <span className="text-sm font-medium text-muted-foreground tabular-nums">{formatUsdcWithUnit(amount)}</span>
    </span>
  );
}

/** CoinGecko attribution link (required wherever a CoinGecko number shows). */
export function CoinGeckoLink({ rate }: { rate: RateJson }) {
  return (
    <a href={rate.attribution.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
      {rate.attribution.text}
    </a>
  );
}

/** Rate time + CoinGecko attribution. Shown wherever a CoinGecko value is shown. */
export function RateNote({ rate, className, currency }: { rate: RateJson | null; className?: string; currency?: DisplayCurrency }) {
  const chosen = useDisplayCurrency();
  if (!rate) return null;
  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      {currencySymbol(currency ?? chosen)} {formatRateAsOf(new Date(rate.asOf))} · <CoinGeckoLink rate={rate} />
    </p>
  );
}

/** "1 USDC = ₦1,368.16, rate as of … · Data provided by CoinGecko", in the chosen currency. */
export function RateLine({ rate }: { rate: RateJson | null }) {
  const want = useDisplayCurrency();
  const kind = useTokenKind();
  if (kind === "cngn") return null;
  if (!rate) return <p className="text-xs text-muted-foreground">Exchange rate unavailable right now, so local values are hidden.</p>;
  const one = toDisplay(1_000_000n, rate, want);
  return (
    <p className="text-xs leading-relaxed text-muted-foreground tabular-nums">
      1 USDC = {fmt(one.perUsdc, one.code)}, {formatRateAsOf(new Date(rate.asOf))} · <CoinGeckoLink rate={rate} />
    </p>
  );
}

/** Under a Pay button: "≈ ₦4,993.36 · rate as of … · Data provided by CoinGecko". */
export function PayAmountNote({ base, rate }: { base: string; rate: RateJson | null }) {
  const kind = useTokenKind();
  const fiat = useFiat(rate)(BigInt(base));
  if (kind === "cngn") {
    return <p className="text-center text-xs text-muted-foreground tabular-nums">Exactly {formatTokenAmount(BigInt(base), "cngn")} leaves your wallet.</p>;
  }
  if (!rate || !fiat) return <p className="text-center text-xs text-muted-foreground">Local value unavailable right now</p>;
  return (
    <p className="text-center text-xs leading-relaxed text-muted-foreground tabular-nums">
      ≈ {fmt(fiat.value, fiat.code)} · {formatRateAsOf(new Date(rate.asOf))} · <CoinGeckoLink rate={rate} />
    </p>
  );
}

/** "Pay 3.68 USDC" / "Pay ₦10,000.00": the exact amount the wallet will be asked for. */
export function payLabel(base: string, kind: "usdc" | "cngn" = "usdc"): string {
  return kind === "cngn" ? `Pay ${formatNgn(cngnFaceNaira(BigInt(base)))}` : `Pay ${formatUsdcWithUnit(BigInt(base))}`;
}

/**
 * cNGN peg health: what CoinGecko prices 1 cNGN at, against its ₦1 target. Shown as data,
 * whichever way it points. On devnet our test cNGN has no market; this is the real cNGN's price.
 */
export function PegLine({ peg }: { peg: PegJson | null }) {
  if (!peg) return <p className="text-xs text-muted-foreground">cNGN market price unavailable right now.</p>;
  const off = Math.abs(peg.deviationPct);
  const where = off < 0.5 ? "within 0.5% of ₦1" : `${off.toFixed(1)}% ${peg.deviationPct < 0 ? "below" : "above"} ₦1`;
  return (
    <p className="text-xs leading-relaxed text-muted-foreground tabular-nums">
      Peg check: the real cNGN trades at {formatNgn(peg.ngnPerCngn)} ({where}), {formatRateAsOf(new Date(peg.asOf))} ·{" "}
      <a href={peg.attribution.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-foreground">
        {peg.attribution.text}
      </a>
    </p>
  );
}
