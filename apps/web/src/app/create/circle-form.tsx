"use client";

import { formatNgn, formatUsdc, ngnToUsdcBase, parseNgn, parseUsdc, usdcToNgn } from "@kolopot/core/format";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { RateNote } from "@/components/kolopot/money";
import { Notice } from "@/components/kolopot/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, type RateJson } from "@/lib/client/api";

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

function parseUsdcInput(text: string): bigint | null {
  const t = text.trim().replace(/^\$/, "");
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  try {
    const v = parseUsdc(t);
    return v >= 10_000n ? v : null;
  } catch {
    return null;
  }
}

/** Two or more options in a rounded track; the chosen one is solid green. */
function Segmented<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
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
  const [currency, setCurrency] = useState<"ngn" | "usdc">("ngn");
  const [amountText, setAmountText] = useState("");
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
  // Without a rate we can't convert naira honestly, so USDC is the only option for USDC circles.
  // A naira (cNGN) circle needs no rate: the amount IS naira.
  const mode = cngn ? "ngn" : rate ? currency : "usdc";
  const naira = mode === "ngn" ? parseNgn(amountText) : null;
  const amount = cngn
    ? naira !== null && Number.isInteger(naira) && naira >= 100 && naira <= 100_000_000
      ? BigInt(naira) * 1_000_000n
      : null
    : mode === "ngn"
      ? naira !== null && rate
        ? ngnToUsdcBase(naira, rate.ngnPerUsdc)
        : null
      : parseUsdcInput(amountText);
  // The ₦ share: what they typed, or the USDC amount at today's rate.
  const shareNgn = mode === "ngn" ? naira : amount !== null && rate ? usdcToNgn(amount, rate.ngnPerUsdc) : null;
  const pot = amount !== null ? amount * BigInt(members) : null;

  const trimmed = name.trim();
  const valid = trimmed.length > 0 && trimmed.length <= 32 && amount !== null && (cngn || amount <= 1_000_000_000_000n);
  const token = cngn ? "cngn" : "usdc";
  useEffect(() => {
    onChange(valid && amount !== null ? { name: trimmed, amount, members, periodSeconds: period, token } : null);
  }, [valid, trimmed, amount, members, period, token, onChange]);

  function switchCurrency(next: "ngn" | "usdc") {
    if (next === mode) return;
    // Carry the amount over so the user doesn't have to retype it.
    if (amount !== null && rate) {
      setAmountText(next === "usdc" ? formatUsdc(amount) : String(Math.round(usdcToNgn(amount, rate.ngnPerUsdc))));
    }
    setCurrency(next);
  }

  const every = period === WEEK ? "every week" : "every month";
  const amountProblem =
    amountText.trim() && amount === null
      ? cngn
        ? "Type a whole naira amount from ₦100, like 10000."
        : mode === "ngn"
        ? "Type an amount in naira, like 10000. It must be worth at least 0.01 USDC."
        : "Type an amount in USDC with at most 2 decimals, like 7.50."
      : null;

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
                setAmountText("");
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
          {cngn ? null : (
            <Segmented
              label="Currency"
              value={mode}
              onPick={switchCurrency}
              options={[
                { value: "ngn", label: "₦ Naira", disabled: !rate },
                { value: "usdc", label: "USDC" },
              ]}
            />
          )}
          <Input
            id="amount"
            inputMode="decimal"
            className="h-14 font-heading text-2xl font-semibold tabular-nums"
            value={amountText}
            placeholder={mode === "ngn" ? "10,000" : "7.50"}
            aria-invalid={amountProblem ? true : undefined}
            aria-describedby="amount-help"
            onChange={(e) => setAmountText(e.target.value)}
          />
          <div id="amount-help" className="flex flex-col gap-1">
            {amountProblem ? (
              <p role="alert" className="text-sm text-destructive">
                {amountProblem}
              </p>
            ) : null}
            {amount !== null && cngn ? (
              <p className="text-sm text-muted-foreground tabular-nums">= {formatUsdc(amount)} cNGN, fixed for the circle.</p>
            ) : amount !== null ? (
              <p className="text-sm text-muted-foreground tabular-nums">
                {mode === "ngn"
                  ? `= ${formatUsdc(amount)} USDC. This USDC amount is what's fixed for the circle.`
                  : shareNgn !== null
                    ? `≈ ${formatNgn(shareNgn)} today.`
                    : null}
              </p>
            ) : null}
            {cngn ? null : rate ? (
              <div className="text-xs leading-relaxed text-muted-foreground tabular-nums">
                <p>1 USDC = {formatNgn(rate.ngnPerUsdc)}</p>
                <RateNote rate={rate} currency="ngn" />
              </div>
            ) : rateLoaded ? (
              <Notice>The naira rate is unavailable right now, so please enter the amount in USDC.</Notice>
            ) : null}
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

      {cngn && amount !== null && pot !== null && naira !== null ? (
        <section className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5 text-sm">
          <p className="font-semibold text-muted-foreground">Each person receives the pot once</p>
          <div className="flex flex-col gap-1.5">
            <p className="font-heading text-3xl font-bold leading-none tracking-tight tabular-nums">{formatNgn(naira * members)}</p>
            <p className="font-medium text-muted-foreground tabular-nums">{formatUsdc(pot)} cNGN</p>
          </div>
          <p className="leading-relaxed">
            {members} people each pay {formatNgn(naira)} in cNGN {every}. Each person receives the pot once:{" "}
            {formatNgn(naira * members)}.
          </p>
        </section>
      ) : amount !== null && pot !== null ? (
        <section className="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 p-5 text-sm">
          <p className="font-semibold text-muted-foreground">Each person receives the pot once</p>
          {/* ₦ big first, USDC under it (same numbers as the sentence below). */}
          {shareNgn !== null ? (
            <div className="flex flex-col gap-1.5">
              <p className="font-heading text-3xl font-bold leading-none tracking-tight tabular-nums">
                {formatNgn(shareNgn * members)}
              </p>
              <p className="font-medium text-muted-foreground tabular-nums">{mode === "ngn" ? "≈ " : ""}{formatUsdc(pot)} USDC</p>
            </div>
          ) : (
            <p className="font-heading text-3xl font-bold leading-none tracking-tight tabular-nums">{formatUsdc(pot)} USDC</p>
          )}
          <p className="leading-relaxed">
            {members} people each pay{" "}
            {shareNgn !== null && mode === "ngn"
              ? `${formatNgn(shareNgn)} (≈ ${formatUsdc(amount)} USDC)`
              : `${formatUsdc(amount)} USDC${shareNgn !== null ? ` (≈ ${formatNgn(shareNgn)})` : ""}`}{" "}
            {every}. Each person receives the pot once:{" "}
            {shareNgn !== null && mode === "ngn"
              ? `${formatNgn(shareNgn * members)} (≈ ${formatUsdc(pot)} USDC)`
              : `${formatUsdc(pot)} USDC${shareNgn !== null ? ` (≈ ${formatNgn(shareNgn * members)})` : ""}`}
            .
          </p>
          {shareNgn !== null ? <p className="text-muted-foreground">Naira values change with the exchange rate.</p> : null}
        </section>
      ) : null}
    </div>
  );
}
