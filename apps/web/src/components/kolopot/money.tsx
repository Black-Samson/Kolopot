import { formatNgn, formatRateAsOf, formatUsdcWithUnit, usdcToNgn } from "@kolopot/core/format";
import type { RateJson } from "@/lib/client/api";
import { cn } from "@/lib/utils";

/** "10.00 USDC" with "≈ ₦13,555.20" under it, or a clear "₦ value unavailable". */
export function Money({ base, rate, big = false, inline = false }: { base: string; rate: RateJson | null; big?: boolean; inline?: boolean }) {
  const amount = BigInt(base);
  if (inline) {
    return (
      <span className="font-semibold text-foreground tabular-nums">
        {formatUsdcWithUnit(amount)}
        {rate ? ` (≈ ${formatNgn(usdcToNgn(amount, rate.ngnPerUsdc))})` : ""}
      </span>
    );
  }
  return (
    <span className="flex flex-col">
      <span className={cn("tabular-nums", big ? "font-heading text-3xl font-bold tracking-tight" : "font-semibold")}>
        {formatUsdcWithUnit(amount)}
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">
        {rate ? `≈ ${formatNgn(usdcToNgn(amount, rate.ngnPerUsdc))}` : "₦ value unavailable right now"}
      </span>
    </span>
  );
}

/**
 * Naira first, big; the exact USDC underneath. For pot cards and headline amounts.
 * Without a rate, USDC moves up and the ₦ line says it's unavailable (never a made-up number).
 */
export function NairaFirst({ base, rate, size = "xl" }: { base: string; rate: RateJson | null; size?: "xl" | "lg" | "md" }) {
  const amount = BigInt(base);
  const big = cn(
    "font-heading font-bold tracking-tight tabular-nums leading-none",
    size === "xl" ? "text-[2.5rem]" : size === "lg" ? "text-3xl" : "text-xl",
  );
  if (!rate) {
    return (
      <span className="flex flex-col gap-1.5">
        <span className={big}>{formatUsdcWithUnit(amount)}</span>
        <span className="text-sm text-muted-foreground">₦ value unavailable right now</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1.5">
      <span className={big}>
        <span className="sr-only">About </span>
        {formatNgn(usdcToNgn(amount, rate.ngnPerUsdc))}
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

/** Rate time + CoinGecko attribution. Shown wherever a ₦ value from CoinGecko is shown. */
export function RateNote({ rate, className }: { rate: RateJson | null; className?: string }) {
  if (!rate) return null;
  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      ₦ {formatRateAsOf(new Date(rate.asOf))} · <CoinGeckoLink rate={rate} />
    </p>
  );
}

/** Under a Pay button: "≈ ₦4,993.36 · rate as of … · Data provided by CoinGecko". */
export function PayAmountNote({ base, rate }: { base: string; rate: RateJson | null }) {
  if (!rate) return <p className="text-center text-xs text-muted-foreground">₦ value unavailable right now</p>;
  return (
    <p className="text-center text-xs leading-relaxed text-muted-foreground tabular-nums">
      ≈ {formatNgn(usdcToNgn(BigInt(base), rate.ngnPerUsdc))} · {formatRateAsOf(new Date(rate.asOf))} ·{" "}
      <CoinGeckoLink rate={rate} />
    </p>
  );
}

/** "Pay 3.68 USDC": the exact amount the wallet will be asked for. */
export function payLabel(base: string): string {
  return `Pay ${formatUsdcWithUnit(BigInt(base))}`;
}
