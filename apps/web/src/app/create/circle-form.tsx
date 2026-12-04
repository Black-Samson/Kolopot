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

/** What the form produces. `amount` is USDC base units: that's what is fixed on-chain. */
export interface FormSettings {
  name: string;
  amount: bigint;
  members: number;
  periodSeconds: number;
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

/**
 * Guided circle form: name, amount in ₦ (default) or USDC with a live CoinGecko conversion,
 * members with +/−, weekly/monthly, and a plain-English summary. Reports valid settings (or
 * null) to the parent through onChange.
 */
export function CircleForm({ onChange }: { onChange: (s: FormSettings | null) => void }) {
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

  // Without a rate we can't convert naira honestly, so USDC is the only option.
  const mode = rate ? currency : "usdc";
  const naira = mode === "ngn" ? parseNgn(amountText) : null;
  const amount = mode === "ngn" ? (naira !== null && rate ? ngnToUsdcBase(naira, rate.ngnPerUsdc) : null) : parseUsdcInput(amountText);
  // The ₦ share: what they typed, or the USDC amount at today's rate.
  const shareNgn = mode === "ngn" ? naira : amount !== null && rate ? usdcToNgn(amount, rate.ngnPerUsdc) : null;
  const pot = amount !== null ? amount * BigInt(members) : null;

  const trimmed = name.trim();
  const valid = trimmed.length > 0 && trimmed.length <= 32 && amount !== null && amount <= 1_000_000_000_000n;
  useEffect(() => {
    onChange(valid && amount !== null ? { name: trimmed, amount, members, periodSeconds: period } : null);
  }, [valid, trimmed, amount, members, period, onChange]);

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
      ? mode === "ngn"
        ? "Type an amount in naira, like 10000. It must be worth at least 0.01 USDC."
        : "Type an amount in USDC with at most 2 decimals, like 7.50."
      : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Circle name</Label>
        <Input id="name" value={name} maxLength={32} placeholder="e.g. Ajo Friends" onChange={(e) => setName(e.target.value)} />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="amount">Each person pays</Label>
          <div className="flex gap-1">
            <Button
              size="sm"
              variant={mode === "ngn" ? "default" : "outline"}
              disabled={!rate}
              onClick={() => switchCurrency("ngn")}
            >
              ₦ Naira
            </Button>
            <Button size="sm" variant={mode === "usdc" ? "default" : "outline"} onClick={() => switchCurrency("usdc")}>
              USDC
            </Button>
          </div>
        </div>
        <Input
          id="amount"
          inputMode="decimal"
          value={amountText}
          placeholder={mode === "ngn" ? "10,000" : "7.50"}
          aria-invalid={amountProblem ? true : undefined}
          onChange={(e) => setAmountText(e.target.value)}
        />
        {amountProblem ? <p className="text-sm text-destructive">{amountProblem}</p> : null}
        {amount !== null ? (
          <p className="text-sm text-muted-foreground">
            {mode === "ngn"
              ? `= ${formatUsdc(amount)} USDC. This USDC amount is what's fixed for the circle.`
              : shareNgn !== null
                ? `≈ ${formatNgn(shareNgn)} today.`
                : null}
          </p>
        ) : null}
        {rate ? (
          <div className="text-xs text-muted-foreground">
            <p>1 USDC = {formatNgn(rate.ngnPerUsdc)}</p>
            <RateNote rate={rate} />
          </div>
        ) : rateLoaded ? (
          <Notice>The naira rate is unavailable right now, so please enter the amount in USDC.</Notice>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label>How many people (including you, if you&apos;re saving too)</Label>
        <div className="flex items-center gap-3">
          <Button size="icon" variant="outline" aria-label="Fewer people" disabled={members <= 2} onClick={() => setMembers((m) => Math.max(2, m - 1))}>
            <Minus />
          </Button>
          <span className="w-10 text-center text-2xl font-bold tabular-nums">{members}</span>
          <Button size="icon" variant="outline" aria-label="More people" disabled={members >= 20} onClick={() => setMembers((m) => Math.min(20, m + 1))}>
            <Plus />
          </Button>
          <span className="text-sm text-muted-foreground">2 to 20</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label>How often</Label>
        <div className="flex gap-2">
          <Button variant={period === WEEK ? "default" : "outline"} onClick={() => setPeriod(WEEK)}>
            Weekly
          </Button>
          <Button variant={period === MONTH ? "default" : "outline"} onClick={() => setPeriod(MONTH)}>
            Monthly
          </Button>
        </div>
      </div>

      {amount !== null && pot !== null ? (
        <div className="rounded-xl border bg-card p-4 text-sm">
          <p className="mb-1 font-semibold">Summary</p>
          <p>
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
          {shareNgn !== null ? <p className="mt-2 text-muted-foreground">Naira values change with the exchange rate.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
