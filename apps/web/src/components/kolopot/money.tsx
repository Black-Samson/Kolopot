import { formatNgn, formatRateAsOf, formatUsdcWithUnit, usdcToNgn } from "@kolopot/core/format";
import type { RateJson } from "@/lib/client/api";

/** "10.00 USDC" with "≈ ₦13,555.20" under it, or a clear "₦ value unavailable". */
export function Money({ base, rate, big = false, inline = false }: { base: string; rate: RateJson | null; big?: boolean; inline?: boolean }) {
  const amount = BigInt(base);
  if (inline) {
    return (
      <span className="font-medium text-foreground">
        {formatUsdcWithUnit(amount)}
        {rate ? ` (≈ ${formatNgn(usdcToNgn(amount, rate.ngnPerUsdc))})` : ""}
      </span>
    );
  }
  return (
    <span className="flex flex-col">
      <span className={big ? "text-3xl font-bold tracking-tight" : "font-semibold"}>{formatUsdcWithUnit(amount)}</span>
      <span className="text-sm text-muted-foreground">
        {rate ? `≈ ${formatNgn(usdcToNgn(amount, rate.ngnPerUsdc))}` : "₦ value unavailable right now"}
      </span>
    </span>
  );
}

/** Rate time + CoinGecko attribution. Shown wherever a ₦ value from CoinGecko is shown. */
export function RateNote({ rate }: { rate: RateJson | null }) {
  if (!rate) return null;
  return (
    <p className="text-xs text-muted-foreground">
      ₦ {formatRateAsOf(new Date(rate.asOf))} ·{" "}
      <a href={rate.attribution.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        {rate.attribution.text}
      </a>
    </p>
  );
}
