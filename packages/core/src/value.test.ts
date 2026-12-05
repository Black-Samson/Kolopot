import { describe, expect, it } from "vitest";
import type { HistoryPoint } from "./rates";
import { describeRateWindow, historyQueryCovering, rateAt, valueContributions } from "./value";

const pt = (date: string, ngn: number): HistoryPoint => ({ date, timestamp: new Date(`${date}T00:00:00Z`), ngnPerUsdc: ngn });

describe("describeRateWindow", () => {
  it("says the naira strengthened when ₦ per USDC fell (the real Dec 2025 → Dec 2026 move)", () => {
    const s = describeRateWindow([pt("2025-12-04", 1447.22), pt("2026-06-01", 1500), pt("2026-12-03", 1355.52)], "1y")!;
    expect(s.change).toBeCloseTo(-0.0634, 3);
    expect(s.sentence).toContain("down 6.3%");
    expect(s.sentence).toContain("naira strengthened");
    expect(s.sentence).not.toContain("weakened");
  });

  it("says the naira weakened when ₦ per USDC rose", () => {
    const s = describeRateWindow([pt("2018-10-04", 356.96), pt("2026-12-03", 1355.52)], "max")!;
    expect(s.sentence).toMatch(/^Since 4 Oct 2018/);
    expect(s.sentence).toContain("up 279.7%");
    expect(s.sentence).toContain("naira weakened");
  });

  it("calls tiny moves flat, and needs 2 points", () => {
    expect(describeRateWindow([pt("2026-09-01", 1000), pt("2026-12-01", 1002)], "3m")!.sentence).toContain("barely moved");
    expect(describeRateWindow([pt("2026-09-01", 1000)], "3m")).toBeNull();
  });
});

describe("rateAt", () => {
  const pts = [pt("2026-12-01", 1350), pt("2026-12-02", 1360), pt("2026-12-03", 1355)];
  it("uses the latest point at or before the time", () => {
    expect(rateAt(pts, new Date("2026-12-02T15:00:00Z"))).toBe(1360);
    expect(rateAt(pts, new Date("2026-12-03T00:00:00Z"))).toBe(1355);
  });
  it("never guesses before the first point or long after the last", () => {
    expect(rateAt(pts, new Date("2026-11-30T23:00:00Z"))).toBeNull();
    expect(rateAt(pts, new Date("2026-12-06T00:00:00Z"))).toBeNull();
  });
});

describe("valueContributions", () => {
  const pts = [pt("2026-12-01", 1400), pt("2026-12-02", 1300)];
  it("compares ₦ when paid with ₦ today, up or down", () => {
    const c = [
      { amount: 10_000_000n, time: new Date("2026-12-01T10:00:00Z") }, // ₦14,000
      { amount: 10_000_000n, time: new Date("2026-12-02T10:00:00Z") }, // ₦13,000
    ];
    const down = valueContributions(c, pts, 1300); // today ₦26,000
    expect(down.total).toBe(20_000_000n);
    expect(down.ngnWhenPaid).toBe(27_000);
    expect(down.ngnToday).toBe(26_000);
    expect(down.sentence).toContain("down 3.7%");
    const up = valueContributions(c, pts, 1450);
    expect(up.sentence).toContain("up 7.4%");
  });

  it("says when there's nothing to value or a day can't be priced", () => {
    expect(valueContributions([], pts, 1300).sentence).toContain("No one has paid in yet");
    const r = valueContributions([{ amount: 1_000_000n, time: new Date("2026-11-01T00:00:00Z") }], pts, 1300);
    expect(r.ngnWhenPaid).toBeNull();
    expect(r.sentence).toContain("couldn't find CoinGecko's rate");
  });
});

describe("historyQueryCovering", () => {
  const now = new Date("2026-12-04T00:00:00Z");
  it("re-uses the chart windows when they cover the payments", () => {
    expect(historyQueryCovering(new Date("2026-11-01T00:00:00Z"), now)).toEqual({ days: 90 });
    expect(historyQueryCovering(new Date("2026-03-01T00:00:00Z"), now)).toEqual({ days: 365 });
    expect(historyQueryCovering(new Date("2025-01-01T00:00:00Z"), now)).toMatchObject({ to: now });
  });
});
