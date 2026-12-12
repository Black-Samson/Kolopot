"use client";

import {
  formatNgn,
  formatUsdc,
  MIN_CONTRIBUTION_CNGN_NAIRA,
  MIN_CONTRIBUTION_USDC,
  ngnToUsdcBase,
  parseUsdc,
  usdcToNgn,
  type FiatCode,
} from "@kolopot/core/format";
import { Loader2, Minus, Plus } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { RateNote } from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type RateJson } from "@/lib/client/api";
import { CURRENCIES, fmt, useDisplayCurrency } from "@/lib/client/currency";

export const WEEK = 7 * 24 * 3600;
export const MONTH = 30 * 24 * 3600;

/**
 * What the form produces. `amount` is in the saving token's base units (USDC, or cNGN for a
 * naira circle; both 6 decimals): that's what is fixed on-chain.
 */
export interface FormSettings {
  name: string;
  amount: bigint;
  members: number;
  periodSeconds: number;
  token: "usdc" | "cngn";
}

const MAX_USDC = 1_000_000_000_000n; // 1,000,000 USDC

function parseUsdcInput(text: string): bigint | null {
  const t = text.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  try {
    const v = parseUsdc(t);
    return v > 0n ? v : null;
  } catch {
    return null;
  }
}

/** "£1,250.50" / "R 150" / "10000" → 1250.5. Up to 2 decimals, more than 0. */
function parseFiat(text: string): number | null {
  const t = text.trim().replace(/[₦R$£€,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

/** Placeholder and "like …" example per input currency (the parser ignores the symbols). */
const EXAMPLE: Record<FiatCode, string> = { ngn: "10,000", zar: "R100", usd: "$5.00", gbp: "£5", eur: "€5" };

/** A fiat amount as typing text: whole numbers for ₦, 2 decimals otherwise. */
const asText = (v: number, code: FiatCode) => (code === "ngn" ? String(Math.round(v)) : v.toFixed(2));

/** Two or more options in a rounded track; the chosen one is solid green. */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  onPick: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-muted p-1">
      {options.map((o) => (
        <Button
          key={String(o.value)}
          variant="ghost"
          aria-pressed={value === o.value}
          disabled={o.disabled}
          onClick={() => onPick(o.value)}
          className="h-10 rounded-lg text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:shadow-sm aria-pressed:hover:bg-primary"
        >
          {o.label}
        </Button>
      ))}
    </div>
  );
}

/**
 * Guided circle form: name, amount in ₦ (default) or USDC with a live CoinGecko conversion,
 * members with +/−, weekly/monthly, and a plain-English summary. Reports valid settings (or
 * null) to the parent through onChange.
 */
export function CircleForm({
  onChange,
  cngnEnabled = false,
}: {
  onChange: (s: FormSettings | null) => void;
  /** Offer "Save in naira (cNGN)" (website create only, when test cNGN is set up). */
  cngnEnabled?: boolean;
}) {
  const [saveIn, setSaveIn] = useState<"usdc" | "cngn">("usdc");
  const [rate, setRate] = useState<RateJson | null>(null);
  const [rateLoaded, setRateLoaded] = useState(false);
  const [name, setName] = useState("");
  // Type in the header's display currency (₦ by default), or in USDC.
  const [currency, setCurrency] = useState<"fiat" | "usdc">("fiat");
  // What was typed, and in which currency, so changing the display currency converts it.
  const [typed, setTyped] = useState<{ text: string; code: FiatCode | "usdc" }>({ text: "", code: "ngn" });
  const want = useDisplayCurrency();
  const [members, setMembers] = useState(5);
  const [period, setPeriod] = useState(WEEK);

  // Live rate, refreshed every minute while the form is open.
  useEffect(() => {
    let alive = true;
    const load = () =>
      api<{ rate: RateJson | null }>("/api/rates").then(
        (r) => alive && (setRate(r.rate), setRateLoaded(true)),
        () => alive && (setRate(null), setRateLoaded(true)),
      );
    void load();
    const id = setInterval(() => void load(), 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  const cngn = cngnEnabled && saveIn === "cngn";
  // 1 USDC in each currency CoinGecko gave us. If it has no rate for the chosen currency we
  // fall back to ₦ (and the label says ₦), never a made-up rate.
  const perUsdc = (code: FiatCode): number | null =>
    rate ? (code === "ngn" ? rate.ngnPerUsdc : (rate.perUsdc?.[code] ?? null)) : null;
  // While the rate loads, assume the chosen currency; once it's in, fall back to ₦ only if
  // CoinGecko didn't return the chosen one.
  const fiat: FiatCode = !rate || perUsdc(want) !== null ? want : "ngn";
  const fiatPer = perUsdc(fiat);
  const fiatInfo = CURRENCIES.find((c) => c.code === fiat)!;
  // Without a rate we can't convert honestly, so USDC is the only option for USDC circles.
  // A naira (cNGN) circle needs no rate: the amount IS naira.
  // Without a rate (after it failed to load) only USDC is possible; while loading, keep the choice.
  const rateLoading = !rateLoaded;
  const mode: "cngn" | "fiat" | "usdc" = cngn ? "cngn" : fiatPer !== null || rateLoading ? currency : "usdc";

  // Read what was typed in the currency it was typed in.
  const typedPer = typed.code === "usdc" ? null : perUsdc(typed.code);
  let amount: bigint | null = null; // USDC (or cNGN) base units
  let parsed = false; // the text is a well-formed number
  if (mode === "cngn") {
    const n = parseFiat(typed.text);
    parsed = n !== null && Number.isInteger(n);
    amount = parsed ? BigInt(n!) * 1_000_000n : null;
  } else if (typed.code === "usdc") {
    amount = parseUsdcInput(typed.text);
    parsed = amount !== null;
  } else {
    const n = parseFiat(typed.text);
    parsed = n !== null;
    amount = n !== null && typedPer !== null ? ngnToUsdcBase(n, typedPer) : null;
  }
  // The input shows the amount in the current mode; if the currency changed since typing, convert.
  const inputText =
    mode === "cngn" || typed.code === (mode === "usdc" ? "usdc" : fiat) || amount === null
      ? typed.text
      : mode === "usdc"
        ? formatUsdc(amount)
        : asText(usdcToNgn(amount, fiatPer!), fiat);
  const onType = (text: string) => setTyped({ text, code: mode === "cngn" ? "ngn" : mode === "usdc" ? "usdc" : fiat });

  const minBase = mode === "cngn" ? BigInt(MIN_CONTRIBUTION_CNGN_NAIRA) * 1_000_000n : MIN_CONTRIBUTION_USDC;
  const tooSmall = amount !== null && amount < minBase;
  const tooLarge = amount !== null && (mode === "cngn" ? amount > 100_000_000n * 1_000_000n : amount > MAX_USDC);
  const share = !tooSmall && !tooLarge ? amount : null;
  // The share in the chosen currency (USDC circles only).
  const shareFiat = share !== null && mode !== "cngn" && fiatPer !== null ? usdcToNgn(share, fiatPer) : null;
  const pot = share !== null ? share * BigInt(members) : null;
  const minFiat = fiatPer !== null ? fmt(usdcToNgn(MIN_CONTRIBUTION_USDC, fiatPer), fiat) : null;

  const trimmed = name.trim();
  const valid = trimmed.length > 0 && trimmed.length <= 32 && share !== null;
  const fixedAmount = share;
  const token = cngn ? "cngn" : "usdc";
  useEffect(() => {
    onChange(valid && fixedAmount !== null ? { name: trimmed, amount: fixedAmount, members, periodSeconds: period, token } : null);
  }, [valid, trimmed, fixedAmount, members, period, token, onChange]);

  function switchCurrency(next: "fiat" | "usdc") {
    if (next === mode) return;
    // Carry the amount over so the user doesn't have to retype it.
    if (amount !== null && fiatPer !== null) {
      setTyped(next === "usdc" ? { text: formatUsdc(amount), code: "usdc" } : { text: asText(usdcToNgn(amount, fiatPer), fiat), code: fiat });
    }
    setCurrency(next);
  }

  const every = period === WEEK ? "every week" : "every month";
  const amountProblem = !typed.text.trim()
    ? null
    : !parsed
      ? mode === "cngn"
        ? "Type a whole naira amount, like 10000."
        : mode === "usdc"
          ? "Type an amount in USDC with at most 2 decimals, like 5.00."
          : `Type an amount in ${fiatInfo.label.replace(/ \(.*\)/, "")}, like ${EXAMPLE[fiat]}.`
      : tooSmall
        ? mode === "cngn"
          ? `Each person needs to pay at least ${formatNgn(MIN_CONTRIBUTION_CNGN_NAIRA)} per round.`
          : `Each person needs to pay at least 0.50 USDC per round${minFiat ? ` (about ${minFiat} today)` : ""}, so the pot is worth the network fees.`
        : tooLarge
          ? "That amount is too large."
          : null;
  const minHint =
    mode === "cngn"
      ? `At least ${formatNgn(MIN_CONTRIBUTION_CNGN_NAIRA)}.`
      : `At least 0.50 USDC${minFiat && mode === "fiat" ? ` (about ${minFiat})` : ""}.`;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-5 rounded-xl border bg-card p-5 shadow-xs">
        <div className="flex flex-col gap-2">
          <Label htmlFor="name">Circle name</Label>
          <Input
            id="name"
            className="h-12 text-base"
            value={name}
            maxLength={32}
            placeholder="e.g. Ajo Friends"
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        {cngnEnabled ? (
          <div className="flex flex-col gap-2">
            <Label>Save in</Label>
            <Segmented
              label="Save in"
              value={saveIn}
              onPick={(v) => {
                setSaveIn(v);
                setTyped({ text: "", code: v === "cngn" ? "ngn" : fiat });
              }}
              options={[
                { value: "usdc", label: "Dollars (USDC)" },
                { value: "cngn", label: "Naira (cNGN)" },
              ]}
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              {cngn
                ? "Everyone pays and receives naira (cNGN, a naira stablecoin). This test version uses devnet test cNGN; on mainnet it would be the real cNGN."
                : "Everyone pays and receives USDC, a dollar stablecoin. Naira amounts are shown at today's rate."}
            </p>
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <Label htmlFor="amount">Each person pays{cngn ? " (in naira)" : ""}</Label>
          {mode === "cngn" ? null : (
            <Segmented
              label="Currency"
              value={mode}
              onPick={switchCurrency}
              options={[
                {
                  value: "fiat",
                  label: rateLoading ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden /> {fiatInfo.symbol} {fiat.toUpperCase()}
                    </>
                  ) : (
                    `${fiatInfo.symbol} ${fiat.toUpperCase()}`
                  ),
                  disabled: !rateLoading && fiatPer === null,
                },
                { value: "usdc", label: "USDC" },
              ]}
            />
          )}
          <Input
            id="amount"
            inputMode="decimal"
            className="h-14 font-heading text-2xl font-semibold tabular-nums"
            value={inputText}
            placeholder={mode === "cngn" ? "10,000" : mode === "usdc" ? "5.00" : EXAMPLE[fiat]}
            aria-invalid={amountProblem ? true : undefined}
            aria-describedby="amount-help"
            onChange={(e) => onType(e.target.value)}
          />
          <div id="amount-help" className="flex flex-col gap-1">
            {amountProblem ? (
              <p role="alert" className="text-sm text-destructive">
                {amountProblem}
              </p>
            ) : share === null ? (
              <p className="text-sm text-muted-foreground tabular-nums">{minHint}</p>
            ) : null}
            {share !== null && mode === "cngn" ? (
              <p className="text-sm text-muted-foreground tabular-nums">= {formatUsdc(share)} cNGN, fixed for the circle.</p>
            ) : share !== null ? (
              <p className="text-sm text-muted-foreground tabular-nums">
                {mode === "fiat"
                  ? `= ${formatUsdc(share)} USDC. This USDC amount is what's fixed for the circle.`
                  : shareFiat !== null
                    ? `≈ ${fmt(shareFiat, fiat)} today.`
                    : null}
              </p>
            ) : null}
            {mode === "cngn" ? null : rate && fiatPer !== null ? (
              <div className="text-xs leading-relaxed text-muted-foreground tabular-nums">
                <p>1 USDC = {fmt(fiatPer, fiat)}</p>
                <RateNote rate={rate} currency={fiat} />
                {fiat !== want ? <p>CoinGecko has no rate for your chosen currency right now, so this uses ₦.</p> : null}
              </div>
            ) : rateLoading ? (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Loader2 className="size-3 animate-spin" aria-hidden /> Getting today&apos;s rate from CoinGecko…
              </p>
            ) : (
              <Notice>The exchange rate is unavailable right now, so please enter the amount in USDC.</Notice>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label className="leading-snug">How many people (including you, if you&apos;re saving too)</Label>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-muted p-1">
            <Button
              size="icon"
              variant="outline"
              className="size-12 rounded-lg bg-card"
              aria-label="Fewer people"
              disabled={members <= 2}
              onClick={() => setMembers((m) => Math.max(2, m - 1))}
            >
              <Minus />
            </Button>
            <span className="flex flex-col items-center">
              <span className="font-heading text-2xl font-bold tabular-nums" aria-live="polite">
                {members}
              </span>
              <span className="text-xs text-muted-foreground">2 to 20</span>
            </span>
            <Button
              size="icon"
              variant="outline"
              className="size-12 rounded-lg bg-card"
              aria-label="More people"
              disabled={members >= 20}
              onClick={() => setMembers((m) => Math.min(20, m + 1))}
            >
              <Plus />
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Label>How often</Label>
          <Segmented
            label="How often"
            value={period}
            onPick={setPeriod}
            options={[
              { value: WEEK, label: "Weekly" },
              { value: MONTH, label: "Monthly" },
            ]}
          />
        </div>
      </section>

      {mode === "cngn" && share !== null && pot !== null ? (
        <section className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5 text-sm">
          <p className="font-semibold text-muted-foreground">Each person receives the pot once</p>
          <div className="flex flex-col gap-1.5">
            <p className="font-heading text-3xl font-bold leading-none tracking-tight tabular-nums">{formatNgn(Number(pot / 1_000_000n))}</p>
            <p className="font-medium text-muted-foreground tabular-nums">{formatUsdc(pot)} cNGN</p>
          </div>
          <p className="leading-relaxed">
            {members} people each pay {formatNgn(Number(share / 1_000_000n))} in cNGN {every}. Each person receives the pot once:{" "}
            {formatNgn(Number(pot / 1_000_000n))}.
          </p>
        </section>
      ) : share !== null && pot !== null ? (
        <section className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5 text-sm">
          <p className="font-semibold text-muted-foreground">Each person receives the pot once</p>
          {/* Local currency big first, USDC under it (same numbers as the sentence below). */}
          {shareFiat !== null ? (
            <div className="flex flex-col gap-1.5">
              <p className="font-heading text-3xl font-bold leading-none tracking-tight tabular-nums">
                {fmt(shareFiat * members, fiat)}
              </p>
              <p className="font-medium text-muted-foreground tabular-nums">{mode === "fiat" ? "≈ " : ""}{formatUsdc(pot)} USDC</p>
            </div>
          ) : (
            <p className="font-heading text-3xl font-bold leading-none tracking-tight tabular-nums">{formatUsdc(pot)} USDC</p>
          )}
          <p className="leading-relaxed">
            {members} people each pay{" "}
            {shareFiat !== null && mode === "fiat"
              ? `${fmt(shareFiat, fiat)} (≈ ${formatUsdc(share)} USDC)`
              : `${formatUsdc(share)} USDC${shareFiat !== null ? ` (≈ ${fmt(shareFiat, fiat)})` : ""}`}{" "}
            {every}. Each person receives the pot once:{" "}
            {shareFiat !== null && mode === "fiat"
              ? `${fmt(shareFiat * members, fiat)} (≈ ${formatUsdc(pot)} USDC)`
              : `${formatUsdc(pot)} USDC${shareFiat !== null ? ` (≈ ${fmt(shareFiat * members, fiat)})` : ""}`}
            .
          </p>
          {shareFiat !== null ? <p className="text-muted-foreground">Local values change with the exchange rate.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
