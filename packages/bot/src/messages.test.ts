import { describe, expect, it } from "vitest";
import * as M from "./messages";
import { activeCircle, RATE, TEN_USDC, W } from "./test/fixtures";
import { phantomBrowseLink } from "./phantom";
import { telegramHtmlProblems } from "./test/telegram-html";

const names = new Map([[W.ada, "ada_o"], [W.chi, "chi<b>"]]);

describe("money and attribution", () => {
  it("shows USDC with the naira value", () => {
    expect(M.money(TEN_USDC, RATE)).toBe("10.00 USDC (≈ ₦13,555.20)");
  });

  it("says the naira value is unavailable instead of guessing", () => {
    expect(M.money(TEN_USDC, null)).toBe("10.00 USDC (₦ value unavailable right now)");
    expect(M.rateFooter(null)).toBe("");
  });

  it("credits CoinGecko with a link and the rate time", () => {
    const f = M.rateFooter(RATE);
    expect(f).toContain("₦ rate as of 3 Dec 2026, 14:05");
    expect(f).toContain('Data provided by <a href="https://www.coingecko.com">CoinGecko</a>');
  });
});

describe("names", () => {
  it("uses @username when known, short wallet otherwise, and escapes HTML", () => {
    expect(M.who(W.ada, names)).toBe("@ada_o");
    expect(M.who(W.bayo, names)).toBe("<code>Bayo…1111</code>");
    expect(M.who(W.chi, names)).toBe("@chi&lt;b&gt;");
  });
});

describe("periodText", () => {
  it("names weekly and monthly", () => {
    expect(M.periodText(M.WEEK_SECONDS)).toBe("every week");
    expect(M.periodText(M.MONTH_SECONDS)).toBe("every month");
    expect(M.periodText(3 * 86400)).toBe("every 3 days");
  });
});

describe("status", () => {
  const base = { name: "Friends", names, rate: RATE, dashboardUrl: "https://k.example/c/x", testToken: false };

  it("shows round, who paid, who is waited on, whose turn and the pot in USDC and ₦", () => {
    const m = M.status({ ...base, circle: activeCircle() });
    expect(m.text).toContain("<b>Friends</b>");
    expect(m.text).toContain("Round <b>2 of 3</b> · 2 of 3 paid");
    expect(m.text).toContain("Pot this round: 30.00 USDC (≈ ₦40,665.60)");
    expect(m.text).toContain("Their turn: <code>Bayo…1111</code>");
    expect(m.text).toContain("1. @ada_o: ✅ paid (had their turn)");
    expect(m.text).toContain("2. <code>Bayo…1111</code>: ✅ paid (gets this pot)");
    expect(m.text).toContain("3. @chi&lt;b&gt;: ⏳ waiting");
    expect(m.text).toContain("Waiting on: @chi&lt;b&gt;");
    expect(m.text).toContain("CoinGecko");
    expect(m.buttons).toEqual([{ text: "Open the dashboard", url: "https://k.example/c/x" }]);
  });

  it("flags test circles", () => {
    expect(M.status({ ...base, circle: activeCircle(), testToken: true }).text).toContain("not real USDC");
  });

  it("says everyone paid when the round is complete", () => {
    const c = activeCircle({ waitingOn: [], roundComplete: true });
    expect(M.status({ ...base, circle: c }).text).toContain("Everyone has paid");
  });

  it("shows seats for an open circle", () => {
    const c = activeCircle({
      status: "open",
      members: [{ wallet: W.ada, slot: 0, paid: false, received: false, isNextRecipient: false }],
      seatsLeft: 2,
      waitingOn: [],
      nextRecipient: null,
    });
    const t = M.status({ ...base, circle: c }).text;
    expect(t).toContain("1 of 3 joined (2 seats left)");
    expect(t).not.toContain("Round");
  });

  it("works without a rate (no ₦, no attribution)", () => {
    const t = M.status({ ...base, circle: activeCircle(), rate: null }).text;
    expect(t).toContain("₦ value unavailable right now");
    expect(t).not.toContain("CoinGecko");
  });
});

describe("newCircleReady", () => {
  it("summarises the circle and escapes the name", () => {
    const m = M.newCircleReady({
      name: "Tolu & co",
      amount: TEN_USDC,
      members: 5,
      periodSeconds: M.WEEK_SECONDS,
      adminName: "@tolu",
      createUrl: "https://k.example/create?x=1",
      rate: RATE,
    });
    expect(m.text).toContain("<b>Tolu &amp; co</b>");
    expect(m.text).toContain("10.00 USDC (≈ ₦13,555.20) every week");
    expect(m.text).toContain("5 members, so 5 rounds");
    expect(m.text).toContain("50.00 USDC");
    expect(m.buttons[0]?.text).toBe("Create the circle");
  });
});

describe("notifications", () => {
  it("contribution names the payer and who is left", () => {
    const t = M.contributionNotice({ name: "Friends", circle: activeCircle(), payer: W.bayo, names }).text;
    expect(t).toBe("✅ <code>Bayo…1111</code> paid round 2 of <b>Friends</b> (2 of 3 paid).\nStill waiting on: @chi&lt;b&gt;");
  });

  it("payout mentions the recipient, amount and the next turn", () => {
    const c = activeCircle({ currentRound: 2, nextRecipient: W.chi });
    const t = M.payoutNotice({
      name: "Friends",
      circle: c,
      paidRound: 1,
      recipient: W.bayo,
      amount: 30_000_000n,
      names,
      rate: RATE,
      dashboardUrl: "https://k.example/c/x",
    }).text;
    expect(t).toContain("Round 2 is done: <code>Bayo…1111</code> received the pot of 30.00 USDC");
    expect(t).toContain("Round 3 of 3 starts now. Next turn: @chi&lt;b&gt;");
  });

  it("payout on the last round says the circle is complete", () => {
    const c = activeCircle({ status: "completed", currentRound: 3, nextRecipient: null, waitingOn: [] });
    const t = M.payoutNotice({
      name: "Friends",
      circle: c,
      paidRound: 2,
      recipient: W.chi,
      amount: 30_000_000n,
      names,
      rate: null,
      dashboardUrl: "https://k.example/c/x",
    }).text;
    expect(t).toContain("That was the last round");
  });

  it("reminder lists everyone still unpaid, in the QR-photo pay layout", () => {
    const m = M.reminderNotice({ name: null, circle: activeCircle(), names, rate: RATE, payUrl: "https://k.example/p", solanaPayUrl: "solana:https://k.example/api/pay/x", testToken: false });
    expect(m.text).toContain("round 2 of your circle is still waiting on @chi&lt;b&gt;");
    expect(m.qr).toBe("solana:https://k.example/api/pay/x");
    expect(m.text).toContain(`<code>${"solana:https://k.example/api/pay/x"}</code>`);
    expect(m.buttons).toEqual([
      { text: "Pay my share", url: "https://k.example/p" },
      { text: "Open in Phantom", url: phantomBrowseLink("https://k.example/p") },
    ]);
  });
});

describe("every message is valid Telegram HTML", () => {
  const nasty = `<b>Tom & "Jerry"</b>`;
  const names = new Map([[W.chi, "chi<script>"]]);
  const c = activeCircle();
  const url = "https://k.example/x?a=1&b=2";
  const cases: Array<[string, M.Message]> = [
    ["HELP", M.HELP],
    ["ERROR", M.ERROR],
    ["welcome linked", M.welcome({ linkedWallet: W.ada, linkUrl: url })],
    ["welcome new", M.welcome({ linkedWallet: null, linkUrl: url })],
    ["NEWCIRCLE_USAGE", M.NEWCIRCLE_USAGE],
    ["newCircleInvalid", M.newCircleInvalid(nasty)],
    ["circleAlreadyRunning", M.circleAlreadyRunning(nasty)],
    ["newCircleReady", M.newCircleReady({ name: nasty, amount: TEN_USDC, members: 3, periodSeconds: M.WEEK_SECONDS, adminName: nasty, createUrl: url, rate: RATE })],
    ["joinInvite", M.joinInvite({ name: nasty, circle: c, joinUrl: url, rate: RATE })],
    ["payPrompt", M.payPrompt({ name: nasty, circle: c, payUrl: url, solanaPayUrl: "solana:https://k.example/api/pay/x", rate: null, testToken: true })],
    ["alreadyPaid", M.alreadyPaid({ name: nasty, circle: c, names })],
    ["status", M.status({ name: nasty, circle: c, names, rate: RATE, dashboardUrl: url, testToken: true })],
    ["contributionNotice", M.contributionNotice({ name: nasty, circle: c, payer: W.chi, names })],
    ["roundCompleteNotice", M.roundCompleteNotice({ name: nasty, circle: c, names, rate: RATE, releaseUrl: url })],
    ["payoutNotice", M.payoutNotice({ name: nasty, circle: c, paidRound: 0, recipient: W.chi, amount: 30_000_000n, names, rate: RATE, dashboardUrl: url })],
    ["reminderNotice", M.reminderNotice({ name: nasty, circle: c, names, rate: RATE, payUrl: url, solanaPayUrl: "solana:https://k.example/api/pay/x", testToken: true })],
    ["circleCreatedNotice", M.circleCreatedNotice({ name: nasty, circle: c, rate: RATE, testToken: true })],
    ["memberJoinedNotice", M.memberJoinedNotice({ name: nasty, circle: c, member: W.chi, slot: 2, names, rate: RATE, payUrl: url, solanaPayUrl: "solana:https://k.example/api/pay/x", testToken: true })],
    ["faucetDone", M.faucetDone({ amount: 100_000_000n, solTopUpLamports: 50_000_000, wallet: W.ada, explorerUrl: url })],
    ["faucetRefused", M.faucetRefused(nasty, new Date())],
    ["DEVATTACH_USAGE", M.DEVATTACH_USAGE],
    ["newCircleGuided", M.newCircleGuided({ adminName: nasty, createUrl: url })],
    ["devDetached", M.devDetached(nasty)],
    ["walletLinked", M.walletLinked({ wallet: W.ada, faucet: true })],
  ];
  it.each(cases)("%s", (_name, m) => {
    expect(telegramHtmlProblems(m.text)).toEqual([]);
  });

  it("the checker itself catches broken HTML", () => {
    expect(telegramHtmlProblems("a < b")).not.toEqual([]);
    expect(telegramHtmlProblems("Tom & Jerry")).not.toEqual([]);
    expect(telegramHtmlProblems("<b>open")).not.toEqual([]);
    expect(telegramHtmlProblems("<div>x</div>")).not.toEqual([]);
    expect(telegramHtmlProblems('<code>ok</code> <a href="https://x">y</a> &amp;')).toEqual([]);
  });
});

describe("pay messages fit in one photo caption (Telegram: 1024 characters)", () => {
  // Worst case: a 20-member circle, 32-character name full of characters HTML must escape,
  // 32-character usernames, the longest ₦ amounts, a test circle, a long production URL.
  const name = "&".repeat(32);
  const wallets = Array.from({ length: 20 }, (_, i) => `W${String(i).padStart(2, "0")}`.padEnd(44, "1"));
  const names = new Map(wallets.map((w, i) => [w, `user_${i}_`.padEnd(32, "x")]));
  const big = activeCircle({
    maxMembers: 20,
    totalRounds: 20,
    currentRound: 18,
    contributionAmount: 1_000_000_000_000n, // 1,000,000 USDC, the maximum
    potSize: 20_000_000_000_000n,
    members: wallets.map((wallet, slot) => ({ wallet, slot, paid: slot === 0, received: false, isNextRecipient: slot === 18 })),
    waitingOn: wallets.slice(1),
    nextRecipient: wallets[0]!,
  });
  const links = {
    payUrl: "https://kolopot.vercel.app/c/G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt/pay",
    solanaPayUrl: "solana:https://kolopot.vercel.app/api/pay/G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt",
    rate: RATE,
    testToken: true,
  };
  const cases: Array<[string, M.Message]> = [
    ["payPrompt", M.payPrompt({ name, circle: big, ...links })],
    ["reminderNotice", M.reminderNotice({ name, circle: big, names, ...links })],
    ["memberJoinedNotice", M.memberJoinedNotice({ name, circle: big, member: wallets[19]!, slot: 19, names, ...links })],
  ];
  it.each(cases)("%s", (_n, m) => {
    expect(M.visibleLength(m.text)).toBeLessThanOrEqual(M.CAPTION_LIMIT);
    expect(telegramHtmlProblems(m.text)).toEqual([]);
    // Everything the caption must carry.
    expect(m.text).toContain("USDC (≈ ₦");
    expect(m.text).toContain("rate as of");
    expect(m.text).toContain('<a href="https://www.coingecko.com">CoinGecko</a>');
    expect(m.text).toContain("Test circle");
    expect(m.text).toContain(`<code>${links.solanaPayUrl}</code>`);
    expect(m.qr).toBe(links.solanaPayUrl);
    expect(m.buttons.map((b) => b.text)).toEqual(["Pay my share", "Open in Phantom"]);
  });

  it("a long waiting list is shortened to \"and N more\" instead of going over", () => {
    const m = M.reminderNotice({ name, circle: big, names, ...links });
    expect(m.text).toMatch(/and \d+ more\./);
    expect(m.text).toContain("@user_1_");
  });

  it("a short waiting list is shown in full", () => {
    const m = M.reminderNotice({ name: "Friends", circle: activeCircle(), names: new Map([[W.chi, "chi"]]), ...links });
    expect(m.text).toContain("still waiting on @chi.");
    expect(m.text).not.toContain("more.");
  });

  it("counts length the way Telegram does", () => {
    expect(M.visibleLength('<b>a</b> &amp; <a href="https://x.example">CoinGecko</a>')).toBe("a & CoinGecko".length);
    expect(M.visibleLength("₦")).toBe(1);
    expect(M.visibleLength("💸")).toBe(2); // UTF-16, like Telegram
  });
});

describe("faucetDone with cNGN", () => {
  it("names both test tokens when cNGN was sent", () => {
    const m = M.faucetDone({ amount: 100_000_000n, cngnAmount: 150_000_000_000n, solTopUpLamports: 0, wallet: "GExo8hWqY4xKZz5x8E8vQ1bQ8nq5j3ym1111111111", explorerUrl: "https://x" });
    expect(m.text).toContain("100.00 USDC and ");
    expect(m.text).toContain("150,000");
  });
});
