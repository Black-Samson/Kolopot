import { describe, expect, it } from "vitest";
import { canUseUrlButtons, CREATE_LINK_TTL_SECONDS, parseNewCircleArgs, validateCircleSettings, verifyCreateLink, webLinks } from "./links";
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
    ["Friends 0 5 weekly", "at least 0.50"],
    ["Friends 0.25 5 weekly", "at least 0.50"],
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

const TOKEN = "123456:TEST_ONLY_not_a_real_token_abcdefghijklmnop";
const NOW = new Date("2026-12-03T12:00:00Z");
const WALLET = "BrkdMBaD68B8Zcgpixz2Z1voSqwRsoUBHzcwZTE9mVAi";
const PARAMS = { name: "A & B", amount: 10_000_000n, members: 5, periodSeconds: WEEK_SECONDS, chatId: -100123, createdBy: 42, wallet: WALLET };

describe("webLinks", () => {
  const l = webLinks("https://kolopot.example/", { botToken: TOKEN, now: () => NOW });
  it("builds page links", () => {
    expect(l.link("abc")).toBe("https://kolopot.example/link?nonce=abc");
    expect(l.pay("C1")).toBe("https://kolopot.example/c/C1/pay");
    expect(l.join("C1")).toBe("https://kolopot.example/c/C1/join");
    expect(l.dashboard("C1")).toBe("https://kolopot.example/c/C1");
  });
  it("encodes create parameters with an expiry and a signature", () => {
    const u = new URL(l.create(PARAMS));
    expect(u.pathname).toBe("/create");
    const { sig, ...rest } = Object.fromEntries(u.searchParams);
    expect(rest).toEqual({
      name: "A & B",
      amount: "10000000",
      members: "5",
      period: String(WEEK_SECONDS),
      chat: "-100123",
      by: "42",
      wallet: WALLET,
      exp: String(NOW.getTime() / 1000 + CREATE_LINK_TTL_SECONDS),
    });
    expect(sig).toMatch(/^[\w-]{43}$/);
  });
  it("refuses to build an unsigned create link", () => {
    expect(() => webLinks("https://kolopot.example").create(PARAMS)).toThrow(/botToken/);
  });
});

describe("verifyCreateLink", () => {
  const q = () => new URL(webLinks("https://k.example", { botToken: TOKEN, now: () => NOW }).create(PARAMS)).searchParams;

  it("accepts an untouched link", () => {
    const { name, amount, members, periodSeconds, ...subject } = PARAMS;
    expect(verifyCreateLink(q(), TOKEN, NOW)).toEqual({
      ok: true,
      value: subject,
      preset: { name, amount, members, periodSeconds },
      expiresAt: new Date(NOW.getTime() + CREATE_LINK_TTL_SECONDS * 1000),
    });
  });

  it.each([
    ["chat", "-100999"],
    ["by", "43"],
    ["wallet", "Gv7BGBnWW8Q6VD4V9FGGwoavJJusHiqfv8NU4TzMDnan"],
    ["amount", "2000000"],
    ["exp", String(NOW.getTime() / 1000 + 10 * CREATE_LINK_TTL_SECONDS)],
  ])("rejects a link with %s changed", (key, value) => {
    const p = q();
    p.set(key, value);
    expect(verifyCreateLink(p, TOKEN, NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects a link signed with another bot's token", () => {
    expect(verifyCreateLink(q(), "999:OTHER_token_abcdefghijklmnopqrstuvwxyz", NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("rejects an expired link", () => {
    const later = new Date(NOW.getTime() + (CREATE_LINK_TTL_SECONDS + 1) * 1000);
    expect(verifyCreateLink(q(), TOKEN, later)).toEqual({ ok: false, reason: "expired" });
  });

  it("rejects missing or malformed fields", () => {
    const p = q();
    p.delete("sig");
    expect(verifyCreateLink(p, TOKEN, NOW)).toEqual({ ok: false, reason: "invalid" });
    const p2 = q();
    p2.set("members", "50");
    expect(verifyCreateLink(p2, TOKEN, NOW)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("form create links (/newcircle with no arguments)", () => {
  const SUBJECT = { chatId: -100123, createdBy: 42, wallet: WALLET };
  const q = () => new URL(webLinks("https://k.example", { botToken: TOKEN, now: () => NOW }).createForm(SUBJECT)).searchParams;

  it("carries only who and where, and verifies with no preset", () => {
    expect([...q().keys()].sort()).toEqual(["by", "chat", "exp", "sig", "wallet"]);
    expect(verifyCreateLink(q(), TOKEN, NOW)).toMatchObject({ ok: true, value: SUBJECT, preset: null });
  });

  it("can't be turned into a preset link or moved to another group", () => {
    const withName = q();
    withName.set("name", "X");
    withName.set("amount", "1000000");
    withName.set("members", "2");
    withName.set("period", String(WEEK_SECONDS));
    expect(verifyCreateLink(withName, TOKEN, NOW)).toEqual({ ok: false, reason: "bad_signature" });
    const otherChat = q();
    otherChat.set("chat", "-100999");
    expect(verifyCreateLink(otherChat, TOKEN, NOW)).toEqual({ ok: false, reason: "bad_signature" });
  });
});

describe("validateCircleSettings", () => {
  const ok = { name: "Ajo", amount: 7_370_000n, members: 5, periodSeconds: WEEK_SECONDS };
  it("accepts sane settings", () => expect(validateCircleSettings(ok)).toBeNull());
  it.each([
    [{ ...ok, name: "  " }, "name"],
    [{ ...ok, name: "x".repeat(33) }, "at most 32"],
    [{ ...ok, amount: 5_000n }, "at least 0.50"],
    [{ ...ok, amount: 490_000n }, "at least 0.50"],
    [{ ...ok, amount: 7_371_234n }, "2 decimal places"],
    [{ ...ok, members: 21 }, "between 2 and 20"],
    [{ ...ok, periodSeconds: 86400 }, "weekly or monthly"],
  ])("rejects %o", (s, problem) => expect(validateCircleSettings(s)).toContain(problem));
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
