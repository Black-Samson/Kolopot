// The value card's numbers: how the ₦/USDC rate moved over a window, and what the circle's
// contributions were worth in naira when paid vs today. Pure functions over real CoinGecko
// history and on-chain contributions. Every sentence is generated from the numbers: nothing
// here assumes which way the rate went.
import { formatNgn, formatUsdcWithUnit, usdcToNgn } from "./format";
import type { HistoryPoint, HistoryQuery } from "./rates";

export type RateWindow = "3m" | "1y" | "3y" | "max";

export const RATE_WINDOWS: Record<RateWindow, { query: { days: number | "max" }; label: string; short: string }> = {
  "3m": { query: { days: 90 }, label: "the last 3 months", short: "3M" },
  "1y": { query: { days: 365 }, label: "the last year", short: "1Y" },
  "3y": { query: { days: 1095 }, label: "the last 3 years", short: "3Y" },
  max: { query: { days: "max" }, label: "all of CoinGecko's history", short: "All" },
};

export const isRateWindow = (v: string): v is RateWindow => Object.hasOwn(RATE_WINDOWS, v);

/** Below this (as a fraction), we call the move "roughly flat". */
const FLAT = 0.005;

const pct = (x: number) => `${(Math.abs(x) * 100).toFixed(1)}%`;
const day = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export interface RateWindowSummary {
  start: HistoryPoint;
  end: HistoryPoint;
  /** end / start − 1, in ₦ per USDC. Positive = the naira weakened against the dollar. */
  change: number;
  sentence: string;
}

/** Describe the move from the first to the last point. null if there are fewer than 2 points. */
export function describeRateWindow(points: HistoryPoint[], window: RateWindow): RateWindowSummary | null {
  if (points.length < 2) return null;
  const start = points[0]!;
  const end = points[points.length - 1]!;
  const change = end.ngnPerUsdc / start.ngnPerUsdc - 1;
  const span = window === "max" ? `since ${day.format(start.timestamp)} (all of CoinGecko's history)` : `over ${RATE_WINDOWS[window].label}`;
  const from = `1 USDC went from ${formatNgn(start.ngnPerUsdc)} to ${formatNgn(end.ngnPerUsdc)}`;
  let sentence: string;
  if (Math.abs(change) < FLAT) {
    sentence = `${cap(span)}, the rate barely moved: ${from}.`;
  } else if (change > 0) {
    sentence = `${cap(span)}, ${from} (up ${pct(change)}). The naira weakened against the dollar, so money kept in USDC buys more naira now.`;
  } else {
    sentence = `${cap(span)}, ${from} (down ${pct(change)}). The naira strengthened against the dollar, so money kept in USDC buys less naira now.`;
  }
  return { start, end, change, sentence };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Contribution {
  amount: bigint;
  time: Date;
}

export interface ContributionValue {
  /** Sum of all contributions, in base units. */
  total: bigint;
  count: number;
  /** ₦ value of each contribution at CoinGecko's rate for its day, summed. null if any couldn't be priced. */
  ngnWhenPaid: number | null;
  /** ₦ value of the total at today's live rate. */
  ngnToday: number;
  /** ngnToday / ngnWhenPaid − 1, or null. */
  change: number | null;
  sentence: string;
}

const DAY_MS = 86_400_000;

/**
 * CoinGecko's rate for the moment `t`: the latest history point at or before it. A payment
 * made before the first point gets nothing (we don't guess backwards); one made after the last
 * point uses it only if it's at most 2 days old.
 */
export function rateAt(points: HistoryPoint[], t: Date): number | null {
  let found: HistoryPoint | null = null;
  for (const p of points) {
    if (p.timestamp.getTime() <= t.getTime()) found = p;
    else break;
  }
  if (!found) return null;
  if (t.getTime() - found.timestamp.getTime() > 2 * DAY_MS) return null;
  return found.ngnPerUsdc;
}

/** The history query that covers payments back to `earliest` (re-uses the chart's cached windows). */
export function historyQueryCovering(earliest: Date, now: Date = new Date()): HistoryQuery {
  const ageDays = (now.getTime() - earliest.getTime()) / DAY_MS;
  if (ageDays < 85) return RATE_WINDOWS["3m"].query;
  if (ageDays < 360) return RATE_WINDOWS["1y"].query;
  return { from: new Date(earliest.getTime() - 2 * DAY_MS), to: now };
}

/** Value the circle's contributions in naira when paid vs at today's rate. */
export function valueContributions(contributions: Contribution[], points: HistoryPoint[], ngnPerUsdcToday: number): ContributionValue {
  const total = contributions.reduce((s, c) => s + c.amount, 0n);
  const ngnToday = usdcToNgn(total, ngnPerUsdcToday);
  if (contributions.length === 0) {
    return { total, count: 0, ngnWhenPaid: null, ngnToday, change: null, sentence: "No one has paid in yet, so there's nothing to value." };
  }
  let ngnWhenPaid: number | null = 0;
  for (const c of contributions) {
    const r = rateAt(points, c.time);
    if (r === null) {
      ngnWhenPaid = null;
      break;
    }
    ngnWhenPaid += usdcToNgn(c.amount, r);
  }
  const paidIn = `Members have paid in ${formatUsdcWithUnit(total)} so far`;
  if (ngnWhenPaid === null) {
    return {
      total,
      count: contributions.length,
      ngnWhenPaid: null,
      ngnToday,
      change: null,
      sentence: `${paidIn}, worth ${formatNgn(ngnToday)} at today's rate. We couldn't find CoinGecko's rate for every payment day, so we don't show a then-vs-now comparison.`,
    };
  }
  ngnWhenPaid = Math.round(ngnWhenPaid * 100) / 100;
  const change = ngnWhenPaid > 0 ? ngnToday / ngnWhenPaid - 1 : null;
  const base = `${paidIn}. In naira that was ${formatNgn(ngnWhenPaid)} on the days it was paid, and it's ${formatNgn(ngnToday)} at today's rate`;
  let sentence: string;
  if (change === null || Math.abs(change) < FLAT) sentence = `${base}: about the same.`;
  else if (change > 0) sentence = `${base}: up ${pct(change)} in naira terms.`;
  else sentence = `${base}: down ${pct(change)} in naira terms.`;
  return { total, count: contributions.length, ngnWhenPaid, ngnToday, change, sentence };
}
