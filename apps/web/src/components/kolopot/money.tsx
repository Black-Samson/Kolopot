"use client";

import { cngnFaceNaira, formatNgn, formatRateAsOf, formatTokenAmount, formatUsdcWithUnit } from "@kolopot/core/format";
import { createContext, useContext, type ReactNode } from "react";
import type { PegJson, RateJson } from "@/lib/client/api";
import { currencySymbol, fmt, toDisplay, useDisplayCurrency, type DisplayCurrency } from "@/lib/client/currency";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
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

const fetchedFmt = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
  timeZoneName: "short",
});

/**
 * Tap an amount to see how it was worked out: the rate, its time and the CoinGecko call it came
 * from. For a naira (cNGN) circle: the face value rule (1 cNGN = ₦1) and where the peg check is.
 */
function Explain({
  base,
  rate,
  children,
  className,
}: {
  base: bigint;
  rate: RateJson | null;
  children: ReactNode;
  className?: string;
}) {
  const kind = useTokenKind();
  const want = useDisplayCurrency();
  const fiat = rate ? toDisplay(base, rate, want) : null;
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          "cursor-help rounded-sm text-left underline decoration-dotted decoration-1 underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring",
          className,
        )}
      >
        {children}
      </PopoverTrigger>
      <PopoverContent className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2 text-sm">
        {kind === "cngn" ? (
          <>
            <p className="font-semibold">{formatNgn(cngnFaceNaira(base))} in cNGN</p>
            <p className="text-muted-foreground">
              Face value: 1 cNGN is designed to equal ₦1, so this is the exact amount on Solana ({formatTokenAmount(base, "cngn")}). The
              real cNGN&apos;s market price can differ: see the peg check on the value page.
            </p>
          </>
        ) : fiat && rate ? (
          <>
            <p className="font-semibold tabular-nums">
              {fmt(fiat.value, fiat.code)} = {formatUsdcWithUnit(base)} × {fmt(fiat.perUsdc, fiat.code)} per USDC
            </p>
            <p className="text-muted-foreground">CoinGecko&apos;s price for USDC, {formatRateAsOf(new Date(rate.asOf))}.</p>
            {rate.source ? (
              <p className="text-xs text-muted-foreground">
                Source: <code className="font-mono break-all">GET {rate.source.endpoint}?{Object.entries(rate.source.params).map(([k, v]) => `${k}=${String(v)}`).join("&")}</code>
                , fetched {fetchedFmt.format(new Date(rate.source.fetchedAt))}.
              </p>
            ) : null}
            <p className="text-xs text-muted-foreground">The exact amount on Solana is {formatUsdcWithUnit(base)}; the local value is an estimate.</p>
          </>
        ) : (
          <p className="text-muted-foreground">The exchange rate is unavailable right now, so only the exact on-chain amount is shown.</p>
        )}
        <a href="https://www.coingecko.com" target="_blank" rel="noreferrer" className="text-xs underline underline-offset-2">
          Data provided by CoinGecko
        </a>
      </PopoverContent>
    </Popover>
  );
}

/** "10.00 USDC" with "≈ ₦13,555.20" under it, or a clear "value unavailable". */
export function Money({ base, rate, big = false, inline = false }: { base: string; rate: RateJson | null; big?: boolean; inline?: boolean }) {
  const amount = BigInt(base);
  const kind = useTokenKind();
  const fiat = useFiat(rate)(amount);
  if (kind === "cngn") {
    // Naira circle: the amount IS naira (1 cNGN = ₦1 face value).
    if (inline) {
      return (
        <Explain base={amount} rate={rate} className="font-semibold text-foreground tabular-nums">
          {formatNgn(cngnFaceNaira(amount))} in cNGN
        </Explain>
      );
    }
    return (
      <span className="flex flex-col">
        <Explain base={amount} rate={rate} className={cn("w-fit tabular-nums", big ? "font-heading text-3xl font-bold tracking-tight" : "font-semibold")}>
          {formatNgn(cngnFaceNaira(amount))}
        </Explain>
        <span className="text-sm text-muted-foreground tabular-nums">{formatTokenAmount(amount, "cngn")}</span>
      </span>
    );
  }
  if (inline) {
    return (
      <span className="font-semibold text-foreground tabular-nums">
        {formatUsdcWithUnit(amount)}
        {fiat ? (
          <>
            {" (≈ "}
            <Explain base={amount} rate={rate}>
              {fmt(fiat.value, fiat.code)}
            </Explain>
            {")"}
          </>
        ) : (
          ""
        )}
      </span>
    );
  }
  return (
    <span className="flex flex-col">
      <span className={cn("tabular-nums", big ? "font-heading text-3xl font-bold tracking-tight" : "font-semibold")}>
        {formatUsdcWithUnit(amount)}
      </span>
      {fiat ? (
        <Explain base={amount} rate={rate} className="w-fit text-sm text-muted-foreground tabular-nums">
          ≈ {fmt(fiat.value, fiat.code)}
        </Explain>
      ) : (
        <span className="text-sm text-muted-foreground tabular-nums">Local value unavailable right now</span>
      )}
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
        <Explain base={amount} rate={rate} className={cn(big, "w-fit")}>
          {formatNgn(cngnFaceNaira(amount))}
        </Explain>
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
      <Explain base={amount} rate={rate} className={cn(big, "w-fit")}>
        <span className="sr-only">About </span>
        {fmt(fiat.value, fiat.code)}
      </Explain>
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
      <Explain base={BigInt(base)} rate={rate}>
        ≈ {fmt(fiat.value, fiat.code)}
      </Explain>{" "}
      · {formatRateAsOf(new Date(rate.asOf))} · <CoinGeckoLink rate={rate} />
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
