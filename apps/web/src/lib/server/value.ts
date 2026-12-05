import "server-only";
import { describeRateWindow, getUsdcNgnHistory, RATE_WINDOWS, type RateWindow } from "@kolopot/core";

export interface RateWindowJson {
  window: RateWindow;
  /** [unix ms, ₦ per USDC] from CoinGecko, oldest first. */
  points: Array<[number, number]>;
  summary: { sentence: string; start: { date: string; ngn: number }; end: { date: string; ngn: number }; change: number } | null;
  /** When we fetched it from CoinGecko (history is cached up to 24 h). */
  fetchedAt: string;
}

/** CoinGecko's ₦/USDC history for a window, plus the generated one-liner. Throws if CoinGecko fails. */
export async function rateWindow(window: RateWindow): Promise<RateWindowJson> {
  const h = await getUsdcNgnHistory(RATE_WINDOWS[window].query);
  const s = describeRateWindow(h.points, window);
  return {
    window,
    points: h.points.map((p) => [p.timestamp.getTime(), p.ngnPerUsdc]),
    summary: s
      ? {
          sentence: s.sentence,
          start: { date: s.start.date, ngn: s.start.ngnPerUsdc },
          end: { date: s.end.date, ngn: s.end.ngnPerUsdc },
          change: s.change,
        }
      : null,
    fetchedAt: h.fetchedAt.toISOString(),
  };
}
