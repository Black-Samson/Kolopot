"use client";

// The display currency, remembered per browser (localStorage). NGN by default. Only currencies
// CoinGecko supports as vs_currency are offered (GHS and KES aren't, checked 11 Dec 2026).
import { formatFiat, usdcToNgn, type FiatCode } from "@kolopot/core/format";
import { useSyncExternalStore } from "react";
import type { RateJson } from "./api";

export type DisplayCurrency = FiatCode;

export const CURRENCIES: { code: DisplayCurrency; label: string; symbol: string }[] = [
  { code: "ngn", label: "Naira (NGN)", symbol: "₦" },
  { code: "zar", label: "Rand (ZAR)", symbol: "R" },
  { code: "usd", label: "US dollar (USD)", symbol: "$" },
  { code: "gbp", label: "Pound (GBP)", symbol: "£" },
  { code: "eur", label: "Euro (EUR)", symbol: "€" },
];

const KEY = "kolopot:currency";
const listeners = new Set<() => void>();

function read(): DisplayCurrency {
  try {
    const v = localStorage.getItem(KEY);
    return CURRENCIES.some((c) => c.code === v) ? (v as DisplayCurrency) : "ngn";
  } catch {
    return "ngn";
  }
}

export function setDisplayCurrency(code: DisplayCurrency) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Private mode: still switch for this page.
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

/** The chosen currency. "ngn" on the server and on first paint, then the saved choice. */
export function useDisplayCurrency(): DisplayCurrency {
  return useSyncExternalStore(subscribe, read, () => "ngn");
}

export const currencySymbol = (code: DisplayCurrency) => CURRENCIES.find((c) => c.code === code)?.symbol ?? "₦";

/**
 * USDC base units → the display currency, using CoinGecko's rate for it. If CoinGecko didn't
 * return that currency, falls back to ₦ (and says so via `code`), never a made-up rate.
 */
export function toDisplay(base: bigint, rate: RateJson, want: DisplayCurrency): { value: number; code: DisplayCurrency; perUsdc: number } {
  const per = want === "ngn" ? rate.ngnPerUsdc : rate.perUsdc?.[want];
  if (per === undefined) return { value: usdcToNgn(base, rate.ngnPerUsdc), code: "ngn", perUsdc: rate.ngnPerUsdc };
  return { value: usdcToNgn(base, per), code: want, perUsdc: per };
}

export const fmt = formatFiat;
