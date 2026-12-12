// The Telegram bot. Works the same with a webhook (Next.js route, production) and with long
// polling (scripts/dev.ts, local testing). All data goes through the BotCore passed in.
import { Bot, BotError, GrammyError, InlineKeyboard, InputFile, type Api, type Context } from "grammy";
import QRCode from "qrcode";
import type { ChatCircle, CircleView } from "@kolopot/core";
import { redact, type BotConfig } from "./config";
import type { BotCore } from "./core";
import { canUseUrlButtons, parseNewCircleArgs, webLinks, type WebLinks } from "./links";
import * as M from "./messages";

export interface CreateBotOptions {
  config: BotConfig;
  /** Enables /devattach and /devdetach. Local development only, never in production. */
  devTools?: boolean;
  log?: (msg: string) => void;
}

/** Command menu shown in Telegram (set with setMyCommands). */
export const COMMANDS = [
  { command: "start", description: "Link your wallet" },
  { command: "newcircle", description: "Start a circle: name amount members weekly|monthly" },
  { command: "attach", description: "Bring a circle you started on the website into this group" },
  { command: "join", description: "Take a seat in this group's circle" },
  { command: "pay", description: "Pay your share for this round" },
  { command: "status", description: "Who has paid and whose turn it is" },
  { command: "card", description: "A status picture to save and share" },
  { command: "faucet", description: "Get 100 test USDC (devnet only)" },
  { command: "help", description: "How Kolopot works" },
] as const;

export interface Sender {
  send(chatId: number, message: M.Message): Promise<void>;
}

/**
 * Sends a Message: URL buttons when the web URL allows it, else the links as plain text.
 * A message with `qr` is ONE photo: the Solana Pay QR code, `text` as its caption, buttons under it.
 */
export function createSender(api: Api, webUrl: string): Sender {
  const buttons = canUseUrlButtons(webUrl);
  return {
    async send(chatId, message) {
      let text = message.text;
      let reply_markup: InlineKeyboard | undefined;
      if (message.buttons.length) {
        if (buttons) {
          reply_markup = new InlineKeyboard();
          for (const b of message.buttons) reply_markup.url(b.text, b.url).row();
        } else {
          // Local dev (localhost): Telegram refuses such buttons, so show the links instead.
          text += "\n\n" + message.buttons.map((b) => `👉 ${M.esc(b.text)}: ${M.esc(b.url)}`).join("\n");
        }
      }
      const extra = { parse_mode: "HTML" as const, ...(reply_markup ? { reply_markup } : {}) };
      const sendText = () => api.sendMessage(chatId, text, { ...extra, link_preview_options: { is_disabled: true } });

      // A QR is only useful if a phone can reach the server (not on localhost).
      if (!message.qr || !buttons) {
        await sendText();
        return;
      }
      const png = await QRCode.toBuffer(message.qr, { type: "png", width: 512, margin: 2, errorCorrectionLevel: "M" });
      const photo = () => new InputFile(png, "kolopot-pay.png");
      if (M.visibleLength(text) > M.CAPTION_LIMIT) {
        // Builders keep captions within the limit; if one ever doesn't, nothing is lost: text + buttons, then the QR.
        await sendText();
        await api.sendPhoto(chatId, photo());
        return;
      }
      try {
        await api.sendPhoto(chatId, photo(), { caption: text, ...extra });
      } catch (e) {
        // The bot can't message this person at all (403): let the caller handle it.
        if (e instanceof GrammyError && e.error_code === 403) throw e;
        // Any other photo failure: still deliver the words and the buttons.
        await sendText();
      }
    },
  };
}

const isGroup = (ctx: Context) => ctx.chat?.type === "group" || ctx.chat?.type === "supergroup";
const isPrivate = (ctx: Context) => ctx.chat?.type === "private";

export function createBot(core: BotCore, opts: CreateBotOptions): Bot {
  const { config } = opts;
  const log = (m: string) => (opts.log ?? console.error)(redact(m, config.token));
  const bot = new Bot(config.token);
  const links: WebLinks = webLinks(config.webUrl, { botToken: config.token });
  const sender = createSender(bot.api, config.webUrl);

  const reply = (ctx: Context, message: M.Message) => sender.send(ctx.chat!.id, message);
  // Bots always have a username; ctx.me is filled by bot.init() (start() and webhookCallback call it).
  const botName = (ctx: Context) => ctx.me.username ?? "";
  const testToken = (c: CircleView) => c.mint !== core.usdcMint();

  async function linkUrlFor(userId: number): Promise<string> {
    const { nonce } = await core.createLinkNonce(userId);
    return links.link(nonce);
  }

  /** The chat's circle and its on-chain state, or null (after telling the user why). */
  async function chatCircle(ctx: Context): Promise<{ row: ChatCircle; circle: CircleView } | null> {
    const row = await core.getCircleForChat(ctx.chat!.id);
    if (!row) {
      await reply(ctx, M.NO_CIRCLE_IN_CHAT);
      return null;
    }
    const circle = await core.getCircle(row.circle);
    if (!circle) {
      log(`circle ${row.circle} for chat ${ctx.chat!.id} not found on chain`);
      await reply(ctx, M.NO_CIRCLE_IN_CHAT);
      return null;
    }
    return { row, circle };
  }

  /** Log (token redacted) and tell the user something went wrong. Never rethrows. */
  async function onError(err: BotError<Context>) {
    const e = err.error;
    log(`Error handling update ${err.ctx.update.update_id}: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    try {
      if (err.ctx.chat) await reply(err.ctx, M.ERROR);
    } catch {
      // Nothing else we can do.
    }
  }

  // Every handler runs inside this boundary. bot.catch alone isn't enough: grammY's
  // handleUpdate (used by the webhook) doesn't call it, and a thrown error would make the
  // webhook return 500 and Telegram resend the update.
  const c = bot.errorBoundary(onError);

  // Keep linked users' usernames fresh so /status can show @names. Best effort.
  c.use(async (ctx, next) => {
    if (ctx.from && !ctx.from.is_bot && ctx.message?.text?.startsWith("/")) {
      core.rememberUsername(ctx.from.id, ctx.from.username ?? null).catch((e: unknown) => {
        log(`rememberUsername failed: ${e instanceof Error ? e.message : String(e)}`);
      });
    }
    await next();
  });

  // ---------- /start ----------
  c.command("start", async (ctx) => {
    if (!isPrivate(ctx)) return reply(ctx, M.startInGroup(botName(ctx)));
    const payload = ctx.match.trim();
    const joinFor = /^join_(-?\d+)$/.exec(payload);
    if (joinFor) return sendJoinDm(ctx.from!.id, Number(joinFor[1]));

    const wallet = await core.getLinkedWallet(ctx.from!.id);
    await reply(ctx, M.welcome({ linkedWallet: wallet, linkUrl: await linkUrlFor(ctx.from!.id) }));
  });

  c.command("help", (ctx) => reply(ctx, M.HELP));

  // ---------- /newcircle ----------
  c.command("newcircle", async (ctx) => {
    if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
    // No arguments → the guided form. With arguments → the typed shortcut.
    const guided = ctx.match.trim() === "";
    const parsed = parseNewCircleArgs(ctx.match);
    if (!guided && !parsed.ok) return reply(ctx, parsed.problem ? M.newCircleInvalid(parsed.problem) : M.NEWCIRCLE_USAGE);

    const wallet = await core.getLinkedWallet(ctx.from!.id);
    if (!wallet) return reply(ctx, M.needLinkedWallet(botName(ctx)));

    const existing = await core.getCircleForChat(ctx.chat.id);
    if (existing) {
      const c = await core.getCircle(existing.circle);
      if (c && c.status !== "completed") return reply(ctx, M.circleAlreadyRunning(existing.name));
    }

    const adminName = ctx.from!.username ? `@${ctx.from!.username}` : ctx.from!.first_name;
    if (guided || !parsed.ok) {
      return reply(ctx, M.newCircleGuided({ adminName, createUrl: links.createForm({ chatId: ctx.chat.id, createdBy: ctx.from!.id, wallet }) }));
    }
    const v = parsed.value;
    await reply(
      ctx,
      M.newCircleReady({
        ...v,
        adminName,
        rate: await core.getNgnRate(),
        createUrl: links.create({ ...v, chatId: ctx.chat.id, createdBy: ctx.from!.id, wallet }),
      }),
    );
  });

  // ---------- /attach ----------
  // Bring a circle created on the website into this group. Checked like /newcircle: the sender's
  // linked wallet must be the circle's admin ON-CHAIN, the token must be USDC, and the group
  // can't already have a running circle.
  c.command("attach", async (ctx) => {
    if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
    const arg = ctx.match.trim();
    // Accept the bare address or any Kolopot link containing /c/<address>.
    const address = /\/c\/([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(arg)?.[1] ?? (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(arg) ? arg : null);
    if (!address) return reply(ctx, M.ATTACH_USAGE);

    const wallet = await core.getLinkedWallet(ctx.from!.id);
    if (!wallet) return reply(ctx, M.needLinkedWallet(botName(ctx)));

    let circle: CircleView | null;
    try {
      circle = await core.getCircle(address);
    } catch {
      circle = null; // not a valid address
    }
    if (!circle) return reply(ctx, M.ATTACH_NOT_FOUND);
    if (circle.admin !== wallet) return reply(ctx, M.ATTACH_NOT_ADMIN);
    if (!core.groupMints().includes(circle.mint)) return reply(ctx, M.ATTACH_WRONG_TOKEN);
    if (circle.status === "completed") return reply(ctx, M.ATTACH_FINISHED);

    const attached = await core.getChatForCircle(address);
    if (attached && attached.chatId !== ctx.chat.id) return reply(ctx, M.ATTACH_OTHER_GROUP);
    if (!attached) {
      const existing = await core.getCircleForChat(ctx.chat.id);
      if (existing && existing.circle !== address) {
        const running = await core.getCircle(existing.circle);
        if (running && running.status !== "completed") return reply(ctx, M.circleAlreadyRunning(existing.name));
      }
    }

    const profile = await core.getCircleProfile(address);
    const name = profile && profile.adminWallet === circle.admin ? profile.name : (attached?.name ?? null);
    if (!attached) await core.attachCircleToChat({ circle: address, chatId: ctx.chat.id, name, createdBy: ctx.from!.id });
    await reply(ctx, M.circleAttached({ name, circle, dashboardUrl: links.dashboard(address), joinUrl: links.join(address) }));
  });

  // ---------- /join ----------
  /** DM the user their next step for joining the circle of `chatId`. Returns false if it couldn't DM. */
  async function sendJoinDm(userId: number, chatId: number): Promise<boolean> {
    const row = await core.getCircleForChat(chatId);
    const circle = row ? await core.getCircle(row.circle) : null;
    let message: M.Message;
    if (!row || !circle) {
      message = M.NO_CIRCLE_IN_CHAT;
    } else {
      const wallet = await core.getLinkedWallet(userId);
      if (!wallet) message = M.linkThenJoin(await linkUrlFor(userId));
      else if (circle.members.some((m) => m.wallet === wallet)) message = M.ALREADY_MEMBER;
      else if (circle.status !== "open") message = M.joinNotOpen(circle);
      else message = M.joinInvite({ name: row.name, circle, joinUrl: links.join(row.circle), rate: await core.getNgnRate() });
    }
    try {
      await sender.send(userId, message);
      return true;
    } catch (e) {
      // 403: the user hasn't started a private chat with the bot yet.
      if (e instanceof GrammyError && e.error_code === 403) return false;
      throw e;
    }
  }

  c.command("join", async (ctx) => {
    if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
    const row = await core.getCircleForChat(ctx.chat.id);
    if (!row) return reply(ctx, M.NO_CIRCLE_IN_CHAT);
    const sent = await sendJoinDm(ctx.from!.id, ctx.chat.id);
    await reply(ctx, sent ? M.JOIN_SENT_TO_DM : M.openDmFirst(botName(ctx), ctx.chat.id));
  });

  // ---------- /pay ----------
  async function payMessageFor(row: ChatCircle, circle: CircleView, wallet: string): Promise<M.Message> {
    const me = circle.members.find((m) => m.wallet === wallet);
    if (!me) return M.NOT_A_MEMBER;
    if (circle.status !== "active") return M.payNotActive(circle);
    if (me.paid) {
      const names = await core.getUsernamesForWallets(circle.waitingOn);
      return M.alreadyPaid({ name: row.name, circle, names });
    }
    const payUrl = links.pay(row.circle);
    return M.payPrompt({
      name: row.name,
      circle,
      payUrl,
      solanaPayUrl: links.solanaPay(row.circle),
      rate: await core.getNgnRate(),
      testToken: testToken(circle),
    });
  }

  c.command("pay", async (ctx) => {
    const wallet = await core.getLinkedWallet(ctx.from!.id);
    if (isGroup(ctx)) {
      if (!wallet) return reply(ctx, M.needLinkedWallet(botName(ctx)));
      const found = await chatCircle(ctx);
      if (!found) return;
      return reply(ctx, await payMessageFor(found.row, found.circle, wallet));
    }
    if (!wallet) return reply(ctx, M.linkThenPay(await linkUrlFor(ctx.from!.id)));
    const mine = (await core.findCirclesForWallet(wallet)).filter((m) => m.circle.status === "active");
    if (mine.length === 0) return reply(ctx, M.NO_CIRCLES_FOR_YOU);
    for (const m of mine.slice(0, 5)) await reply(ctx, await payMessageFor(m.chat, m.circle, wallet));
  });

  // ---------- /status ----------
  c.command("status", async (ctx) => {
    if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
    const found = await chatCircle(ctx);
    if (!found) return;
    const { row, circle } = found;
    const [names, rate] = await Promise.all([
      core.getUsernamesForWallets(circle.members.map((m) => m.wallet)),
      core.getNgnRate(),
    ]);
    await reply(
      ctx,
      M.status({ name: row.name, circle, names, rate, dashboardUrl: links.dashboard(row.circle), testToken: testToken(circle) }),
    );
  });

  // ---------- /card ----------
  c.command("card", async (ctx) => {
    if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
    const found = await chatCircle(ctx);
    if (!found) return;
    const { row } = found;
    const imageUrl = links.statusImage(row.circle, Date.now());
    const dashboardUrl = links.dashboard(row.circle);
    // Telegram downloads the picture itself, so it must be on a public URL (not localhost).
    if (!canUseUrlButtons(config.webUrl)) return reply(ctx, M.cardAsLink({ name: row.name, imageUrl, dashboardUrl }));
    try {
      await ctx.api.sendPhoto(ctx.chat!.id, imageUrl, {
        caption: M.cardCaption({ name: row.name, dashboardUrl, valueUrl: links.value(row.circle) }),
        parse_mode: "HTML",
      });
    } catch (e) {
      // e.g. Telegram timed out fetching it: still give the group the picture as a link.
      if (!(e instanceof GrammyError)) throw e;
      log(`/card sendPhoto failed: ${e.description}`);
      await reply(ctx, M.cardAsLink({ name: row.name, imageUrl, dashboardUrl }));
    }
  });

  // ---------- /faucet (devnet only) ----------
  c.command("faucet", async (ctx) => {
    if (!core.faucetEnabled()) return reply(ctx, M.FAUCET_DISABLED);
    const wallet = await core.getLinkedWallet(ctx.from!.id);
    if (!wallet) {
      return isGroup(ctx) ? reply(ctx, M.needLinkedWallet(botName(ctx))) : reply(ctx, M.linkThenFaucet(await linkUrlFor(ctx.from!.id)));
    }
    await reply(ctx, M.FAUCET_WORKING);
    const r = await core.requestTestUsdc(wallet);
    if (!r.ok) return reply(ctx, M.faucetRefused(r.message, r.nextClaimAt));
    await reply(
      ctx,
      M.faucetDone({ amount: r.amount, cngnAmount: r.cngnAmount, solTopUpLamports: r.solTopUpLamports, wallet, explorerUrl: core.explorerTxUrl(r.signature) }),
    );
  });

  // ---------- dev only ----------
  if (opts.devTools) {
    const isChatAdmin = async (ctx: Context) => {
      const member = await ctx.getChatMember(ctx.from!.id);
      return member.status === "creator" || member.status === "administrator";
    };

    c.command("devattach", async (ctx) => {
      if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
      const [address, ...nameParts] = ctx.match.trim().split(/\s+/).filter(Boolean);
      if (!address) return reply(ctx, M.DEVATTACH_USAGE);
      if (!(await isChatAdmin(ctx))) {
        return reply(ctx, { text: "Only a group admin can attach a circle.", buttons: [] });
      }
      let circle: CircleView | null;
      try {
        circle = await core.getCircle(address);
      } catch {
        circle = null; // not a valid address
      }
      if (!circle) return reply(ctx, { text: "I couldn't find a Kolopot circle at that address on devnet.", buttons: [] });
      const name = nameParts.join(" ").slice(0, 32) || "Test circle";
      await core.attachCircleToChat({ circle: address, chatId: ctx.chat.id, name, createdBy: ctx.from!.id });
      await reply(ctx, { text: `Attached <b>${M.esc(name)}</b> to this group (dev only). Try /status.`, buttons: [] });
    });

    // Unhook the group's current circle so a new one can be started. Nothing on-chain changes.
    c.command("devdetach", async (ctx) => {
      if (!isGroup(ctx)) return reply(ctx, M.GROUP_ONLY);
      if (!(await isChatAdmin(ctx))) {
        return reply(ctx, { text: "Only a group admin can detach a circle.", buttons: [] });
      }
      const row = await core.detachChatCircle(ctx.chat.id);
      await reply(ctx, row ? M.devDetached(row.name) : M.NO_CIRCLE_IN_CHAT);
    });
  }

  bot.catch(onError);

  return bot;
}
