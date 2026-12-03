import { describe, expect, it } from "vitest";
import { canUseUrlButtons, parseNewCircleArgs, webLinks } from "./links";
import { MONTH_SECONDS, WEEK_SECONDS } from "./messages";

describe("parseNewCircleArgs", () => {
  it("parses a simple command", () => {
    expect(parseNewCircleArgs("Friends 10 5 weekly")).toEqual({
      ok: true,
      value: { name: "Friends", amount: 10_000_000n, members: 5, periodSeconds: WEEK_SECONDS },
    });
  });

  it("allows spaces in the name and decimals in the amount", () => {
    const r = parseNewCircleArgs("  Lagos Ajo Crew  12.50 3 Monthly ");
    expect(r).toEqual({ ok: true, value: { name: "Lagos Ajo Crew", amount: 12_500_000n, members: 3, periodSeconds: MONTH_SECONDS } });
  });

  it("returns usage (no problem text) when empty", () => {
    expect(parseNewCircleArgs("")).toEqual({ ok: false, problem: null });
  });

  it.each([
    ["Friends 10 5", "missing"],
    ["Friends ten 5 weekly", "isn't an amount"],
    ["Friends 10.123 5 weekly", "2 decimal places"],
    ["Friends 0 5 weekly", "more than 0"],
    ["Friends 10 1 weekly", "between 2 and 20"],
    ["Friends 10 21 weekly", "between 2 and 20"],
    ["Friends 10 5 daily", "weekly"],
    ["Friends 10 x weekly", "number of members"],
    [`${"x".repeat(33)} 10 5 weekly`, "at most 32"],
  ])("rejects %s", (input, problem) => {
    const r = parseNewCircleArgs(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problem).toContain(problem);
  });
});

describe("webLinks", () => {
  const l = webLinks("https://kolopot.example/");
  it("builds page links", () => {
    expect(l.link("abc")).toBe("https://kolopot.example/link?nonce=abc");
    expect(l.pay("C1")).toBe("https://kolopot.example/c/C1/pay");
    expect(l.join("C1")).toBe("https://kolopot.example/c/C1/join");
    expect(l.dashboard("C1")).toBe("https://kolopot.example/c/C1");
  });
  it("encodes create parameters", () => {
    const u = new URL(
      l.create({ name: "A & B", amount: 10_000_000n, members: 5, periodSeconds: WEEK_SECONDS, chatId: -100123, createdBy: 42, wallet: "W1" }),
    );
    expect(u.pathname).toBe("/create");
    expect(Object.fromEntries(u.searchParams)).toEqual({
      name: "A & B",
      amount: "10000000",
      members: "5",
      period: String(WEEK_SECONDS),
      chat: "-100123",
      by: "42",
      wallet: "W1",
    });
  });
});

describe("canUseUrlButtons", () => {
  it("refuses local addresses Telegram rejects", () => {
    expect(canUseUrlButtons("http://localhost:3000")).toBe(false);
    expect(canUseUrlButtons("http://127.0.0.1:3000")).toBe(false);
    expect(canUseUrlButtons("not a url")).toBe(false);
  });
  it("accepts public hosts", () => {
    expect(canUseUrlButtons("https://kolopot.vercel.app")).toBe(true);
    expect(canUseUrlButtons("https://abc.trycloudflare.com")).toBe(true);
  });
});
