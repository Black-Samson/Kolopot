"use client";

import { CURRENCIES, setDisplayCurrency, useDisplayCurrency, type DisplayCurrency } from "@/lib/client/currency";

/**
 * Which currency to show amounts in, next to USDC. Remembered in this browser. A native
 * <select>: the phone's own picker is the easiest to use one-handed.
 */
export function CurrencyPicker() {
  const value = useDisplayCurrency();
  return (
    <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <span className="sr-only sm:not-sr-only">Show in</span>
      <select
        aria-label="Show amounts in"
        value={value}
        onChange={(e) => setDisplayCurrency(e.target.value as DisplayCurrency)}
        className="h-9 rounded-lg border bg-card px-2 text-sm font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        title="Rates from CoinGecko. Ghana cedi and Kenyan shilling aren't offered: CoinGecko doesn't publish a rate for them."
      >
        {CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.symbol} {c.code.toUpperCase()}
          </option>
        ))}
      </select>
    </label>
  );
}
