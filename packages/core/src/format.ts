// Money formatting. Amounts stay integers in base units (bigint) until display.

export const USDC_DECIMALS = 6;

const pow10 = (n: number) => 10n ** BigInt(n);

/**
 * Parse a user-typed USDC amount ("10", "10.5", "1,000.25") into base units.
 * Throws on negatives, more than `decimals` decimal places, or anything that isn't a number.
 */
export function parseUsdc(input: string, decimals = USDC_DECIMALS): bigint {
  const s = input.trim().replace(/,/g, "");
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) throw new Error(`"${input}" is not a valid amount`);
  const whole = m[1] ?? "0";
  const frac = m[2] ?? "";
  if (frac.length > decimals) {
    throw new Error(`"${input}" has more than ${decimals} decimal places`);
  }
  return BigInt(whole) * pow10(decimals) + BigInt(frac.padEnd(decimals, "0") || "0");
}

/**
 * Base units → display string with 2 decimals and thousands separators, e.g. 1234500000n → "1,234.50".
 * Rounds half up at the 2nd decimal.
 */
export function formatUsdc(baseUnits: bigint, decimals = USDC_DECIMALS): string {
  const negative = baseUnits < 0n;
  const abs = negative ? -baseUnits : baseUnits;
  // Cents, rounded half up.
  let cents: bigint;
  if (decimals >= 2) {
    const div = pow10(decimals - 2);
    cents = (abs + div / 2n) / div;
  } else {
    cents = abs * pow10(2 - decimals);
  }
  const whole = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = (cents % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${frac}`;
}

/** Base units → "10.00 USDC". */
export function formatUsdcWithUnit(baseUnits: bigint, decimals = USDC_DECIMALS): string {
  return `${formatUsdc(baseUnits, decimals)} USDC`;
}

/**
 * Naira value of a USDC amount, for display only (the chain never sees this number).
 * The rate is a float from CoinGecko; the result is rounded to whole kobo.
 */
export function usdcToNgn(baseUnits: bigint, ngnPerUsdc: number, decimals = USDC_DECIMALS): number {
  if (!Number.isFinite(ngnPerUsdc) || ngnPerUsdc < 0) {
    throw new Error("ngnPerUsdc must be a non-negative finite number");
  }
  // Split into whole + fractional parts so large amounts keep their precision.
  const scale = pow10(decimals);
  const whole = Number(baseUnits / scale);
  const frac = Number(baseUnits % scale) / Number(scale);
  return Math.round((whole + frac) * ngnPerUsdc * 100) / 100;
}

const ngnFormatter = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" });

/** 1447.92 → "₦1,447.92". */
export function formatNgn(naira: number): string {
  return ngnFormatter.format(naira);
}

const asOfFormatter = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Africa/Lagos",
  timeZoneName: "short",
});

/** "rate as of 3 Dec 2026, 14:05 WAT" (Lagos time). */
export function formatRateAsOf(when: Date): string {
  return `rate as of ${asOfFormatter.format(when)}`;
}

/** "10.00 USDC (≈ ₦13,571.00)". */
export function formatUsdcAndNgn(baseUnits: bigint, ngnPerUsdc: number): string {
  return `${formatUsdcWithUnit(baseUnits)} (≈ ${formatNgn(usdcToNgn(baseUnits, ngnPerUsdc))})`;
}

/**
 * Naira typed by a user → USDC base units, rounded to whole cents (on-chain amounts are fixed
 * in USDC; we keep them to 2 decimals so they read cleanly). Returns null for anything that
 * isn't a positive number or rounds to less than 0.01 USDC.
 */
export function ngnToUsdcBase(naira: number, ngnPerUsdc: number): bigint | null {
  if (!Number.isFinite(naira) || naira <= 0 || !Number.isFinite(ngnPerUsdc) || ngnPerUsdc <= 0) return null;
  const cents = Math.round((naira / ngnPerUsdc) * 100);
  if (cents < 1 || !Number.isSafeInteger(cents)) return null;
  return BigInt(cents) * 10_000n;
}

/** Parse a typed naira amount ("10,000", "₦10000.50"). null if it isn't a positive number. */
/**
 * Smallest share per person per round: 0.50 USDC. Below that a circle isn't worth the network
 * fees and the pot is too small to matter. Naira (cNGN) circles: whole naira, at least ₦500.
 */
export const MIN_CONTRIBUTION_USDC = 500_000n;
export const MIN_CONTRIBUTION_CNGN_NAIRA = 500;

export function parseNgn(input: string): number | null {
  const s = input.trim().replace(/[₦,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** Display currencies (codes in CoinGecko's lowercase form). See rates.ts DISPLAY_CURRENCIES. */
export type FiatCode = "ngn" | "zar" | "usd" | "gbp" | "eur";

const fiatFormatters = new Map<FiatCode, Intl.NumberFormat>();

/** 1447.92, "ngn" → "₦1,447.92"; 17.4, "zar" → "R17.40"; 0.75, "gbp" → "£0.75". */
export function formatFiat(value: number, code: FiatCode): string {
  if (code === "ngn") return formatNgn(value);
  let f = fiatFormatters.get(code);
  if (!f) {
    f = new Intl.NumberFormat("en-NG", { style: "currency", currency: code.toUpperCase(), currencyDisplay: "narrowSymbol" });
    fiatFormatters.set(code, f);
  }
  return f.format(value);
}

/** "usdc" or "cngn": what a circle saves in (see tokens.ts). */
export type TokenKindCode = "usdc" | "cngn";

/** 10_000_000_000n, "cngn" → "10,000.00 cNGN"; "usdc" → "10,000.00 USDC". Both have 6 decimals. */
export function formatTokenAmount(baseUnits: bigint, kind: TokenKindCode): string {
  return kind === "cngn" ? `${formatUsdc(baseUnits)} cNGN` : formatUsdcWithUnit(baseUnits);
}

/** cNGN base units → its face value in naira (1 cNGN = ₦1 by design; the market price can differ). */
export function cngnFaceNaira(baseUnits: bigint): number {
  return usdcToNgn(baseUnits, 1);
}
