// Runs real updates through the bot with Telegram's API replaced by a recorder and a fake core.
import { describe, expect, it } from "vitest";
import type { ChatCircle, CircleView } from "@kolopot/core";
import { InputFile, type Bot } from "grammy";
import type { Update } from "grammy/types";

type UserFromGetMe = Bot["botInfo"];
import { createBot } from "./bot";
import * as M from "./messages";
import { phantomBrowseLink } from "./phantom";
import type { BotCore } from "./core";
import type { FaucetResult } from "@kolopot/core";
import { activeCircle, CIRCLE, RATE, USDC, W } from "./test/fixtures";
import { telegramHtmlProblems } from "./test/telegram-html";

const GROUP = -100555;
const ADA = 11;
const FAKE_TOKEN = "123456:" + "A".repeat(35);
const ME: UserFromGetMe = {
  id: 123456,
  is_bot: true,
  first_name: "Kolopot",
  username: "kolopot_test_bot",
  can_join_groups: true,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
} as UserFromGetMe;

interface Setup {
  circle?: CircleView | null;
  chatRow?: ChatCircle | null;
  wallets?: Record<number, string>;
  dmBlocked?: boolean;
  chatAdmin?: boolean;
  webUrl?: string;
  devTools?: boolean;
  faucet?: boolean;
  faucetResult?: FaucetResult;
  photoFails?: boolean;
  profile?: { name: string; adminWallet: string } | null;
  mints?: string[];
}

function setup(s: Setup = {}) {
  const sent: Array<{ chatId: number; text: string; buttons: string[]; parseMode: unknown }> = [];
  const photos: Array<{ chatId: number; caption: string; photo: unknown; buttons: string[] }> = [];
  const faucetCalls: string[] = [];
  const attached: unknown[] = [];
  const detached: unknown[] = [];
  const logs: string[] = [];
  const row: ChatCircle | null =
    s.chatRow === undefined ? { circle: CIRCLE, chatId: GROUP, name: "Friends", createdBy: ADA, createdAt: new Date() } : s.chatRow;
  const circle = s.circle === undefined ? activeCircle() : s.circle;

  const core: BotCore = {
    getCircle: async () => circle,
    getCircleForChat: async (chatId) => (row && row.chatId === chatId ? row : null),
    getChatForCircle: async () => row,
    attachCircleToChat: async (input) => {
      attached.push(input);
    },
    detachChatCircle: async () => {
      detached.push(true);
      return row;
    },
    findCirclesForWallet: async (wallet) =>
      row && circle && circle.members.some((m) => m.wallet === wallet) ? [{ chat: row, circle }] : [],
    getUsernamesForWallets: async () => new Map([[W.chi, "chi"]]),
    rememberUsername: async () => {},
    createLinkNonce: async () => ({ nonce: "NONCE123", expiresAt: new Date() }),
    getLinkedWallet: async (id) => s.wallets?.[id] ?? null,
    getNgnRate: async () => RATE,
    usdcMint: () => USDC,
    faucetEnabled: () => s.faucet ?? false,
    requestTestUsdc: async (wallet) => {
      faucetCalls.push(wallet);
      return s.faucetResult ?? { ok: true, signature: "SIG", amount: 100_000_000n, mint: "M", solTopUpLamports: 0, cngnAmount: 0n };
    },
    explorerTxUrl: (sig) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
    getCircleProfile: async () => s.profile ?? null,
    groupMints: () => s.mints ?? [USDC],
  };

  const bot = createBot(core, {
    config: { token: FAKE_TOKEN, webUrl: s.webUrl ?? "https://kolopot.example" },
    devTools: s.devTools,
    log: (m) => logs.push(m),
  });
  bot.botInfo = ME;
  bot.api.config.use(async (_prev, method, payload) => {
    const p = payload as Record<string, unknown>;
    if (method === "sendMessage") {
      const chatId = Number(p.chat_id);
      if (s.dmBlocked && chatId > 0) {
        return { ok: false, error_code: 403, description: "Forbidden: bot can't initiate conversation with a user" } as never;
      }
      const kb = (p.reply_markup as { inline_keyboard?: Array<Array<{ text: string; url: string }>> } | undefined)
        ?.inline_keyboard;
      const problems = telegramHtmlProblems(String(p.text));
      if (problems.length) throw new Error(`Telegram would reject this HTML (${problems.join("; ")}):\n${String(p.text)}`);
      sent.push({
        chatId,
        text: String(p.text),
        buttons: (kb ?? []).flat().map((b) => `${b.text} -> ${b.url}`),
        parseMode: p.parse_mode,
      });
      return { ok: true, result: { message_id: sent.length, date: 0, chat: { id: chatId, type: "private" } } } as never;
    }
    if (method === "sendPhoto") {
      const problems = telegramHtmlProblems(String(p.caption));
      if (problems.length) throw new Error(`Telegram would reject this caption (${problems.join("; ")})`);
      if (s.photoFails) return { ok: false, error_code: 400, description: "Bad Request: failed to get HTTP URL content" } as never;
      const kb = (p.reply_markup as { inline_keyboard?: Array<Array<{ text: string; url: string }>> } | undefined)?.inline_keyboard;
      photos.push({ chatId: Number(p.chat_id), caption: String(p.caption), photo: p.photo, buttons: (kb ?? []).flat().map((b) => `${b.text} -> ${b.url}`) });
      return { ok: true, result: { message_id: 1000 + photos.length, date: 0, chat: { id: Number(p.chat_id), type: "private" } } } as never;
    }
    if (method === "getChatMember") {
      return { ok: true, result: { status: s.chatAdmin ? "administrator" : "member", user: { id: ADA } } } as never;
    }
    throw new Error(`unexpected API call ${method}`);
  });

  let updateId = 1;
  const send = (text: string, chat: "group" | "private" = "group", from = ADA) => {
    const chatObj = chat === "group" ? { id: GROUP, type: "supergroup", title: "Test" } : { id: from, type: "private", first_name: "Ada" };
    const entityLen = text.split(" ")[0]!.length;
    const update = {
      update_id: updateId++,
      message: {
        message_id: updateId,
        date: 0,
        chat: chatObj,
        from: { id: from, is_bot: false, first_name: "Ada", username: "ada" },
        text,
        entities: text.startsWith("/") ? [{ type: "bot_command", offset: 0, length: entityLen }] : [],
      },
    } as unknown as Update;
    return bot.handleUpdate(update);
  };

  return { bot, send, sent, photos, attached, detached, logs, faucetCalls };
}

describe("/start", () => {
  it("DMs a link-wallet button with a fresh nonce", async () => {
    const t = setup();
    await t.send("/start", "private");
    expect(t.sent[0]?.text).toContain("<b>Step 1:</b> link your wallet");
    expect(t.sent[0]?.buttons).toEqual(["Link your wallet -> https://kolopot.example/link?nonce=NONCE123"]);
  });

  it("puts links in the text when the web URL is localhost", async () => {
    const t = setup({ webUrl: "http://localhost:3000" });
    await t.send("/start", "private");
    expect(t.sent[0]?.buttons).toEqual([]);
    expect(t.sent[0]?.text).toContain("👉 Link your wallet: http://localhost:3000/link?nonce=NONCE123");
  });
});

describe("/card", () => {
  it("sends the status picture from a fresh URL with links and attribution", async () => {
    const t = setup();
    await t.send("/card");
    expect(t.sent).toHaveLength(0);
    expect(t.photos).toHaveLength(1);
    expect(t.photos[0]?.chatId).toBe(GROUP);
    expect(String(t.photos[0]?.photo)).toMatch(new RegExp(`^https://kolopot\\.example/api/og/status/${CIRCLE}\\?v=\\d+$`));
    expect(t.photos[0]?.caption).toContain("<b>Friends</b> right now");
    expect(t.photos[0]?.caption).toContain(`href="https://kolopot.example/c/${CIRCLE}/value"`);
    expect(t.photos[0]?.caption).toContain('<a href="https://www.coingecko.com');
  });

  it("falls back to a link when Telegram can't fetch the picture, or on localhost", async () => {
    const t = setup({ photoFails: true });
    await t.send("/card");
    expect(t.sent[0]?.buttons[0]).toMatch(/^Open the picture -> https:\/\/kolopot\.example\/api\/og\/status\//);
    expect(t.logs.join("\n")).toContain("/card sendPhoto failed");
    const local = setup({ webUrl: "http://localhost:3000" });
    await local.send("/card");
    expect(local.photos).toHaveLength(0);
    expect(local.sent[0]?.text).toContain("👉 Open the picture: http://localhost:3000/api/og/status/");
  });

  it("only works in a group with a circle", async () => {
    const t = setup();
    await t.send("/card", "private");
    expect(t.sent[0]?.text).toContain("in your group chat");
    const none = setup({ chatRow: null });
    await none.send("/card");
    expect(none.sent[0]?.text).toContain("doesn't have a circle yet");
  });
});

describe("/status", () => {
  it("shows the chat's circle from the chain", async () => {
    const t = setup();
    await t.send("/status");
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]?.chatId).toBe(GROUP);
    expect(t.sent[0]?.text).toContain("Round <b>2 of 3</b>");
    expect(t.sent[0]?.text).toContain("Waiting on: @chi");
    expect(t.sent[0]?.buttons).toEqual([`Open the dashboard -> https://kolopot.example/c/${CIRCLE}`]);
  });

  it("explains how to start when the chat has no circle", async () => {
    const t = setup({ chatRow: null });
    await t.send("/status");
    expect(t.sent[0]?.text).toContain("doesn't have a circle yet");
  });

  it("answers politely and logs (without the token) when something breaks", async () => {
    const t = setup();
    t.bot.api.config.use(async (prev, method, payload, signal) => {
      if (method === "sendMessage" && t.sent.length === 0 && !(payload as { text: string }).text.startsWith("Sorry")) {
        t.sent.push({ chatId: 0, text: "(dropped)", buttons: [], parseMode: undefined });
        throw new Error(`boom https://api.telegram.org/bot${FAKE_TOKEN}/sendMessage`);
      }
      return prev(method, payload, signal);
    });
    await t.send("/status");
    expect(t.sent.at(-1)?.text).toContain("Sorry, something went wrong");
    expect(t.logs.join("\n")).toContain("boom");
    expect(t.logs.join("\n")).not.toContain("A".repeat(35));
  });
});

describe("/newcircle", () => {
  it("with no arguments offers the guided form (signed, no preset settings)", async () => {
    const t = setup({ chatRow: null, wallets: { [ADA]: W.ada } });
    await t.send("/newcircle");
    expect(t.sent[0]?.text).toContain("Let's start a savings circle");
    const url = new URL(t.sent[0]!.buttons[0]!.replace(/^Create a circle -> /, ""));
    expect(url.pathname).toBe("/create");
    expect([...url.searchParams.keys()].sort()).toEqual(["by", "chat", "exp", "sig", "wallet"]);
  });

  it("needs a linked wallet", async () => {
    const t = setup({ chatRow: null });
    await t.send("/newcircle Friends 10 3 weekly");
    expect(t.sent[0]?.text).toContain("link your wallet first");
  });

  it("refuses while another circle is running in the group", async () => {
    const t = setup({ wallets: { [ADA]: W.ada } });
    await t.send("/newcircle Friends 10 3 weekly");
    expect(t.sent[0]?.text).toContain("already has a circle running");
  });

  it("replies with a create button carrying the parameters", async () => {
    const t = setup({ chatRow: null, wallets: { [ADA]: W.ada } });
    await t.send("/newcircle Friends 10 3 weekly");
    expect(t.sent[0]?.text).toContain("New circle: <b>Friends</b>");
    const url = new URL(t.sent[0]!.buttons[0]!.split(" -> ")[1]!);
    expect(url.pathname).toBe("/create");
    expect(url.searchParams.get("amount")).toBe("10000000");
    expect(url.searchParams.get("chat")).toBe(String(GROUP));
    expect(url.searchParams.get("wallet")).toBe(W.ada);
  });

  it("shows usage for bad input", async () => {
    const t = setup({ wallets: { [ADA]: W.ada } });
    await t.send("/newcircle Friends 10 3 daily");
    expect(t.sent[0]?.text).toContain("&quot;weekly&quot; or &quot;monthly&quot;");
  });

  it("only works in groups", async () => {
    const t = setup();
    await t.send("/newcircle Friends 10 3 weekly", "private");
    expect(t.sent[0]?.text).toContain("use this command in your group");
  });
});

describe("/join", () => {
  const open = activeCircle({
    status: "open",
    members: [{ wallet: W.ada, slot: 0, paid: false, received: false, isNextRecipient: false }],
    seatsLeft: 2,
    waitingOn: [],
    nextRecipient: null,
  });

  it("DMs the join link and confirms in the group", async () => {
    const t = setup({ circle: open, wallets: { [ADA]: W.bayo } });
    await t.send("/join");
    expect(t.sent[0]?.chatId).toBe(ADA);
    expect(t.sent[0]?.buttons).toEqual([`Join the circle -> https://kolopot.example/c/${CIRCLE}/join`]);
    expect(t.sent[1]?.chatId).toBe(GROUP);
    expect(t.sent[1]?.text).toContain("sent you a private message");
  });

  it("sends the link-wallet step first if not linked", async () => {
    const t = setup({ circle: open });
    await t.send("/join");
    expect(t.sent[0]?.text).toContain("Before you can join, link your wallet");
  });

  it("asks the user to open a DM when the bot can't message them", async () => {
    const t = setup({ circle: open, wallets: { [ADA]: W.bayo }, dmBlocked: true });
    await t.send("/join");
    expect(t.sent[0]?.chatId).toBe(GROUP);
    expect(t.sent[0]?.buttons).toEqual([`Get my join link -> https://t.me/kolopot_test_bot?start=join_${GROUP}`]);
  });

  it("the deep link from the group sends the join link in DM", async () => {
    const t = setup({ circle: open, wallets: { [ADA]: W.bayo } });
    await t.send(`/start join_${GROUP}`, "private");
    expect(t.sent[0]?.buttons[0]).toContain("/join");
  });

  it("says when the circle is full", async () => {
    const t = setup({ wallets: { [ADA]: "SomeoneNew1111111111111111111111111111111111" } });
    await t.send("/join");
    expect(t.sent[0]?.text).toContain("is full");
  });
});

describe("/pay", () => {
  it("sends ONE message: the QR photo, the explanation as its caption, the pay buttons under it", async () => {
    const t = setup({ wallets: { [ADA]: W.chi } });
    await t.send("/pay");
    expect(t.sent).toHaveLength(0); // no separate text message any more
    expect(t.photos).toHaveLength(1);
    const p = t.photos[0]!;
    expect(p.chatId).toBe(GROUP);
    expect(p.photo).toBeInstanceOf(InputFile); // the QR code, generated here
    expect(p.caption).toContain("Your share: 10.00 USDC (≈ ₦13,555.20)");
    expect(p.caption).toContain("rate as of");
    expect(p.caption).toContain('<a href="https://www.coingecko.com">CoinGecko</a>');
    expect(p.caption).toContain("Or copy this Solana Pay link into a wallet that supports it:");
    expect(p.caption).toContain(`<code>solana:https://kolopot.example/api/pay/${CIRCLE}</code>`);
    expect(M.visibleLength(p.caption)).toBeLessThanOrEqual(M.CAPTION_LIMIT);
    const page = `https://kolopot.example/c/${CIRCLE}/pay`;
    expect(p.buttons).toEqual([`Pay my share -> ${page}`, `Open in Phantom -> ${phantomBrowseLink(page)}`]);
  });

  it("still sends the words and buttons if the photo fails", async () => {
    const t = setup({ wallets: { [ADA]: W.chi }, photoFails: true });
    await t.send("/pay");
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]?.text).toContain("Your share: 10.00 USDC");
    expect(t.sent[0]?.buttons[0]).toBe(`Pay my share -> https://kolopot.example/c/${CIRCLE}/pay`);
  });

  it("on localhost sends text with the links and no QR", async () => {
    const t = setup({ wallets: { [ADA]: W.chi }, webUrl: "http://localhost:3000" });
    await t.send("/pay");
    expect(t.photos).toHaveLength(0);
    expect(t.sent[0]?.text).toContain("👉 Pay my share: http://localhost:3000/c/");
  });

  it("tells a member who already paid", async () => {
    const t = setup({ wallets: { [ADA]: W.ada } });
    await t.send("/pay");
    expect(t.sent[0]?.text).toContain("already paid round 2");
  });

  it("works in DM by finding the user's circles", async () => {
    const t = setup({ wallets: { [ADA]: W.chi } });
    await t.send("/pay", "private");
    expect(t.photos[0]?.chatId).toBe(ADA);
    expect(t.photos[0]?.buttons[0]).toBe(`Pay my share -> https://kolopot.example/c/${CIRCLE}/pay`);
  });

  it("says when the user isn't a member", async () => {
    const t = setup({ wallets: { [ADA]: "SomeoneNew1111111111111111111111111111111111" } });
    await t.send("/pay");
    expect(t.sent[0]?.text).toContain("not a member");
  });
});

describe("/devattach", () => {
  it("doesn't exist unless dev tools are on", async () => {
    const t = setup({ chatAdmin: true });
    await t.send(`/devattach ${CIRCLE}`);
    expect(t.sent).toHaveLength(0);
    expect(t.attached).toHaveLength(0);
  });

  it("is limited to group admins", async () => {
    const t = setup({ devTools: true, chatAdmin: false });
    await t.send(`/devattach ${CIRCLE}`);
    expect(t.sent[0]?.text).toContain("Only a group admin");
    expect(t.attached).toHaveLength(0);
  });

  it("attaches a circle that exists on chain", async () => {
    const t = setup({ devTools: true, chatAdmin: true });
    await t.send(`/devattach ${CIRCLE} Devnet Test`);
    expect(t.attached).toEqual([{ circle: CIRCLE, chatId: GROUP, name: "Devnet Test", createdBy: ADA }]);
    expect(t.sent[0]?.text).toContain("Attached <b>Devnet Test</b>");
  });

  it("refuses an address with no circle", async () => {
    const t = setup({ devTools: true, chatAdmin: true, circle: null });
    await t.send(`/devattach ${CIRCLE}`);
    expect(t.sent[0]?.text).toContain("couldn't find");
  });
});

describe("/attach", () => {
  const WEB = { name: "Market Women", adminWallet: W.ada };
  const open = () => activeCircle({ status: "open", currentRound: 0, members: [], seatsLeft: 3, waitingOn: [], nextRecipient: null });

  it("explains usage without an address", async () => {
    const t = setup({ chatRow: null, wallets: { [ADA]: W.ada } });
    await t.send("/attach");
    expect(t.sent[0]?.text).toContain("followed by your circle");
  });

  it("needs a linked wallet", async () => {
    const t = setup({ chatRow: null });
    await t.send(`/attach ${CIRCLE}`);
    expect(t.sent[0]?.text).toContain("link your wallet");
    expect(t.attached).toHaveLength(0);
  });

  it("only lets the on-chain admin attach", async () => {
    const t = setup({ chatRow: null, circle: open(), wallets: { [ADA]: W.bayo }, profile: WEB });
    await t.send(`/attach ${CIRCLE}`);
    expect(t.sent[0]?.text).toContain("Only the person who started");
    expect(t.attached).toHaveLength(0);
  });

  it("attaches a web circle by its link, using the saved name", async () => {
    const t = setup({ chatRow: null, circle: open(), wallets: { [ADA]: W.ada }, profile: WEB });
    await t.send(`/attach https://kolopot.example/c/${CIRCLE}/join`);
    expect(t.attached).toEqual([{ circle: CIRCLE, chatId: GROUP, name: "Market Women", createdBy: ADA }]);
    expect(t.sent[0]?.text).toContain("<b>Market Women</b> is now linked");
    expect(t.sent[0]?.buttons[0]).toContain(`/c/${CIRCLE}/join`);
  });

  it("refuses a circle already attached to another group", async () => {
    const t = setup({
      chatRow: { circle: CIRCLE, chatId: -100999, name: "X", createdBy: 1, createdAt: new Date() },
      circle: open(),
      wallets: { [ADA]: W.ada },
    });
    await t.send(`/attach ${CIRCLE}`);
    expect(t.sent[0]?.text).toContain("another group");
    expect(t.attached).toHaveLength(0);
  });

  it("refuses circles that don't use USDC", async () => {
    const t = setup({ chatRow: null, circle: open(), wallets: { [ADA]: W.ada }, mints: ["Other111111111111111111111111111111111111111"] });
    await t.send(`/attach ${CIRCLE}`);
    expect(t.sent[0]?.text).toContain("doesn't save in USDC");
  });
});

describe("formatting", () => {
  it("sends every message as Telegram HTML, so <code> and links render", async () => {
    const t = setup({ wallets: { [ADA]: W.ada } });
    for (const cmd of ["/help", "/status", "/pay", "/newcircle Friends 10 5 weekly", "/join"]) await t.send(cmd);
    await t.send("/start", "private");
    expect(t.sent.length).toBeGreaterThan(5);
    for (const m of t.sent) expect(m.parseMode).toBe("HTML");
    // The CoinGecko credit is a real link, and wallets are <code>.
    const status = t.sent.find((m) => m.text.includes("Round <b>2 of 3</b>"))!;
    expect(status.text).toContain('<a href="https://www.coingecko.com');
    expect(t.sent.some((m) => m.text.includes("<code>"))).toBe(true);
  });
});

describe("/faucet", () => {
  it("says it's devnet-only when the faucet isn't configured", async () => {
    const t = setup({ wallets: { [ADA]: W.ada } });
    await t.send("/faucet", "private");
    expect(t.sent[0]?.text).toContain("only available on the devnet");
    expect(t.faucetCalls).toEqual([]);
  });

  it("asks an unlinked user to link first", async () => {
    const t = setup({ faucet: true });
    await t.send("/faucet", "private");
    expect(t.sent[0]?.buttons).toEqual(["Link your wallet -> https://kolopot.example/link?nonce=NONCE123"]);
    expect(t.faucetCalls).toEqual([]);
  });

  it("mints to the linked wallet and links the transaction", async () => {
    const t = setup({ faucet: true, wallets: { [ADA]: W.ada } });
    await t.send("/faucet");
    expect(t.faucetCalls).toEqual([W.ada]);
    expect(t.sent[1]?.text).toContain("Sent 100.00 USDC (test tokens)");
    expect(t.sent[1]?.buttons).toEqual(["See it on Solana Explorer -> https://explorer.solana.com/tx/SIG?cluster=devnet"]);
  });

  it("explains the 24-hour limit", async () => {
    const t = setup({
      faucet: true,
      wallets: { [ADA]: W.ada },
      faucetResult: { ok: false, reason: "cooldown", message: "This wallet already got test USDC in the last 24 hours.", nextClaimAt: new Date("2026-12-04T09:00:00Z") },
    });
    await t.send("/faucet");
    expect(t.sent[1]?.text).toContain("last 24 hours. You can get more after");
  });
});

describe("/devdetach", () => {
  it("doesn't exist without dev tools", async () => {
    const t = setup({ chatAdmin: true });
    await t.send("/devdetach");
    expect(t.detached).toEqual([]);
    expect(t.sent).toEqual([]);
  });
  it("is refused for non-admins", async () => {
    const t = setup({ devTools: true, chatAdmin: false });
    await t.send("/devdetach");
    expect(t.detached).toEqual([]);
    expect(t.sent[0]?.text).toContain("Only a group admin");
  });
  it("detaches the group's circle for an admin", async () => {
    const t = setup({ devTools: true, chatAdmin: true });
    await t.send("/devdetach");
    expect(t.detached).toHaveLength(1);
    expect(t.sent[0]?.text).toContain("Detached <b>Friends</b>");
  });
});

describe("buttons", () => {
  it("Phantom's browse link only ever appears as \"Open in Phantom\", after our own pay page", async () => {
    // On a computer the browse link only reaches Phantom's website, so it's never the only or first way.
    const runs: Array<[Setup, string, "group" | "private"]> = [
      [{}, "/start", "private"],
      [{ wallets: { [ADA]: W.ada } }, "/start", "private"],
      [{}, "/start join_" + GROUP, "private"],
      [{ wallets: { [ADA]: W.ada }, chatRow: null }, "/newcircle", "group"],
      [{ wallets: { [ADA]: W.ada }, chatRow: null }, "/newcircle Friends 10 5 weekly", "group"],
      [{ wallets: { [ADA]: W.chi } }, "/pay", "group"],
      [{ wallets: { [ADA]: W.chi } }, "/pay", "private"],
      [{}, "/status", "group"],
      [{ photoFails: true }, "/card", "group"],
      [{ dmBlocked: true }, "/join", "group"],
    ];
    let buttons = 0;
    for (const [s, text, chat] of runs) {
      const t = setup(s);
      await t.send(text, chat);
      for (const m of [...t.sent, ...t.photos]) {
        buttons += m.buttons.length;
        m.buttons.forEach((b, i) => {
          if (!/phantom\.(com|app)\/ul\/browse/.test(b)) return;
          expect(b).toMatch(/^Open in Phantom -> /);
          expect(i).toBeGreaterThan(0);
          expect(m.buttons[0]).toMatch(/^Pay my share -> https:\/\/kolopot\.example\/c\/.+\/pay$/);
          expect(b).toContain(encodeURIComponent(`https://kolopot.example/c/${CIRCLE}/pay`));
        });
      }
    }
    expect(buttons).toBeGreaterThan(5);
  });
});
