"use client";

import { formatRateAsOf, formatUsdcWithUnit } from "@kolopot/core/format";
import type { RateJson } from "@/lib/client/api";
import { currencySymbol, fmt, toDisplay, useDisplayCurrency, type DisplayCurrency } from "@/lib/client/currency";
import { cn } from "@/lib/utils";

// Amounts are USDC on-chain. Alongside, we show the value in the visitor's chosen currency
// (₦ by default) at CoinGecko's rate. Without a rate we say it's unavailable: never a guess.

function useFiat(rate: RateJson | null) {
  const want = useDisplayCurrency();
  return (base: bigint) => (rate ? toDisplay(base, rate, want) : null);
}

/** "10.00 USDC" with "≈ ₦13,555.20" under it, or a clear "value unavailable". */
export function Money({ base, rate, big = false, inline = false }: { base: string; rate: RateJson | null; big?: boolean; inline?: boolean }) {
  const amount = BigInt(base);
  const fiat = useFiat(rate)(amount);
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
  const fiat = useFiat(rate)(amount);
  const big = cn(
    "font-heading font-bold tracking-tight tabular-nums leading-none",
    size === "xl" ? "text-[2.5rem]" : size === "lg" ? "text-3xl" : "text-xl",
  );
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
  const fiat = useFiat(rate)(BigInt(base));
  if (!rate || !fiat) return <p className="text-center text-xs text-muted-foreground">Local value unavailable right now</p>;
  return (
    <p className="text-center text-xs leading-relaxed text-muted-foreground tabular-nums">
      ≈ {fmt(fiat.value, fiat.code)} · {formatRateAsOf(new Date(rate.asOf))} · <CoinGeckoLink rate={rate} />
    </p>
  );
}

/** "Pay 3.68 USDC": the exact amount the wallet will be asked for. */
export function payLabel(base: string): string {
  return `Pay ${formatUsdcWithUnit(BigInt(base))}`;
}
