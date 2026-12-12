import { describe, expect, it } from "vitest";
import {
  formatFiat,
  formatNgn,
  formatRateAsOf,
  formatUsdc,
  formatUsdcAndNgn,
  formatUsdcWithUnit,
  parseUsdc,
  usdcToNgn,
} from "./format";

describe("parseUsdc", () => {
  it("parses whole and fractional amounts into base units", () => {
    expect(parseUsdc("10")).toBe(10_000_000n);
    expect(parseUsdc("10.5")).toBe(10_500_000n);
    expect(parseUsdc("0.000001")).toBe(1n);
    expect(parseUsdc(" 1,000.25 ")).toBe(1_000_250_000n);
    expect(parseUsdc("7.")).toBe(7_000_000n);
  });

  it("rejects bad input", () => {
    expect(() => parseUsdc("-1")).toThrow();
    expect(() => parseUsdc("abc")).toThrow();
    expect(() => parseUsdc("")).toThrow();
    expect(() => parseUsdc("1.0000001")).toThrow(/decimal places/);
    expect(() => parseUsdc("1e6")).toThrow();
  });
});

describe("formatUsdc", () => {
  it("shows 2 decimals with thousands separators", () => {
    expect(formatUsdc(0n)).toBe("0.00");
    expect(formatUsdc(10_000_000n)).toBe("10.00");
    expect(formatUsdc(1_234_500_000n)).toBe("1,234.50");
    expect(formatUsdc(1_000_000_000_000n)).toBe("1,000,000.00");
  });

  it("rounds half up at the second decimal", () => {
    expect(formatUsdc(1_004_999n)).toBe("1.00");
    expect(formatUsdc(1_005_000n)).toBe("1.01");
    expect(formatUsdc(9_999_999n)).toBe("10.00");
  });

  it("handles negatives and other decimals", () => {
    expect(formatUsdc(-2_500_000n)).toBe("-2.50");
    expect(formatUsdc(150n, 2)).toBe("1.50");
    expect(formatUsdc(15n, 1)).toBe("1.50");
  });

  it("round-trips with parseUsdc", () => {
    for (const s of ["0.00", "1.23", "30.00", "12,345.67"]) {
      expect(formatUsdc(parseUsdc(s))).toBe(s);
    }
  });

  it("adds the unit", () => {
    expect(formatUsdcWithUnit(30_000_000n)).toBe("30.00 USDC");
  });
});

describe("naira", () => {
  it("converts USDC base units to naira, rounded to kobo", () => {
    expect(usdcToNgn(1_000_000n, 1447.92)).toBe(1447.92);
    expect(usdcToNgn(10_000_000n, 1357.1)).toBe(13571);
    expect(usdcToNgn(1n, 1500)).toBe(0); // 0.0015 naira
    expect(usdcToNgn(0n, 1500)).toBe(0);
  });

  it("rejects invalid rates", () => {
    expect(() => usdcToNgn(1n, Number.NaN)).toThrow();
    expect(() => usdcToNgn(1n, -1)).toThrow();
  });

  it("formats as en-NG currency", () => {
    expect(formatNgn(1447.92)).toBe("₦1,447.92");
    expect(formatNgn(13571)).toBe("₦13,571.00");
    expect(formatNgn(0)).toBe("₦0.00");
  });

  it("combines USDC and naira", () => {
    expect(formatUsdcAndNgn(10_000_000n, 1357.1)).toBe("10.00 USDC (≈ ₦13,571.00)");
  });

  it("shows the rate time in Lagos time", () => {
    expect(formatRateAsOf(new Date("2026-12-03T13:05:00Z"))).toBe("rate as of 3 Dec 2026, 14:05 WAT");
  });
});

describe("naira input", () => {
  it("converts typed naira to whole-cent USDC base units", async () => {
    const { ngnToUsdcBase } = await import("./format");
    // ₦10,000 at ₦1,357.10 per USDC = 7.3687… → 7.37 USDC
    expect(ngnToUsdcBase(10_000, 1357.1)).toBe(7_370_000n);
    expect(ngnToUsdcBase(5, 1357.1)).toBeNull(); // < 0.01 USDC after rounding
    expect(ngnToUsdcBase(0, 1357.1)).toBeNull();
    expect(ngnToUsdcBase(10_000, 0)).toBeNull();
  });
  it("parses typed naira", async () => {
    const { parseNgn } = await import("./format");
    expect(parseNgn("10,000")).toBe(10_000);
    expect(parseNgn("₦ 2500.50")).toBe(2500.5);
    expect(parseNgn("abc")).toBeNull();
    expect(parseNgn("-5")).toBeNull();
    expect(parseNgn("1.234")).toBeNull();
  });
});

describe("formatFiat", () => {
  it("formats each display currency with its own symbol", () => {
    expect(formatFiat(1447.92, "ngn")).toBe(formatNgn(1447.92));
    expect(formatFiat(17.4, "zar")).toMatch(/^R\s?17\.40$/);
    expect(formatFiat(0.75, "gbp")).toBe("£0.75");
    expect(formatFiat(0.86, "eur")).toBe("€0.86");
    expect(formatFiat(1, "usd")).toBe("$1.00");
  });
});
