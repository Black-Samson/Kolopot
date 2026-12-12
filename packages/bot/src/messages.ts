// Every message the bot sends, as pure functions (no network), so they can be unit-tested.
// Telegram HTML parse mode: anything user-supplied goes through esc().
//
// Tone: short, plain English, friendly. Say "pot", "round", "your turn", "link your wallet".
// Avoid "transaction", "PDA", "sign", "on-chain" unless there's no plain way to say it.
import {
  COINGECKO_ATTRIBUTION,
  formatNgn,
  formatRateAsOf,
  formatTokenAmount,
  formatUsdcWithUnit,
  usdcToNgn,
  type CircleView,
} from "@kolopot/core";
import { phantomBrowseLink } from "./phantom";

export interface Button {
  text: string;
  url: string;
}

/**
 * Pay buttons, under the QR photo. "Pay my share" opens our own pay page, which picks the right
 * way for the device (wallet extension on a computer; Phantom / Solflare / Solana Pay on a phone).
 * "Open in Phantom" is Phantom's browse link to that same page: one tap into the wallet on a
 * phone. Telegram can't tell us the device, and on a computer that link only reaches Phantom's
 * website, so the caption says it's for phones and "Pay my share" always comes first.
 */
export const payButtons = (payUrl: string): Button[] => [
  { text: "Pay my share", url: payUrl },
  { text: "Open in Phantom", url: phantomBrowseLink(payUrl) },
];

export interface Message {
  /** Telegram HTML. With `qr`, this is the photo's caption (keep it within CAPTION_LIMIT). */
  text: string;
  buttons: Button[];
  /** Solana Pay link. When set (and the web URL is public), the message is sent as ONE photo:
   *  this link as a QR code, `text` as its caption, `buttons` under it. */
  qr?: string;
}

/** Telegram's limit for a photo caption: 1024 characters of visible text (tags don't count). */
export const CAPTION_LIMIT = 1024;

/** Length as Telegram counts it after parsing HTML: tags removed, entities as one character,
 *  in UTF-16 code units (what JavaScript's .length counts). */
export function visibleLength(html: string): number {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&(amp|lt|gt|quot);/g, "_").length;
}

/** The Solana Pay link as tap-to-copy text (Telegram copies <code> on tap). */
const solanaPayLines = (solanaPayUrl: string) =>
  `Or copy this Solana Pay link into a wallet that supports it:\n<code>${esc(solanaPayUrl)}</code>`;

/** A pay message in the QR-photo layout. `body` is everything above the pay instructions. */
function payMessage(body: string, input: { payUrl: string; solanaPayUrl: string; rate: NgnRate; testToken: boolean }): Message {
  return {
    text:
      body +
      "\n\nTap <b>Pay my share</b>, or scan the QR with your phone. On a phone, <b>Open in Phantom</b> goes straight to the wallet." +
      `\n${solanaPayLines(input.solanaPayUrl)}` +
      (input.testToken ? TEST_TOKEN_NOTE : "") +
      rateFooter(input.rate),
    buttons: payButtons(input.payUrl),
    qr: input.solanaPayUrl,
  };
}

/** "@a, @b and 3 more": as many names as fit, so a caption stays within Telegram's limit. */
function fitWaiting(build: (waiting: string) => Message, wallets: string[], names: Map<string, string>): Message {
  for (let shown = wallets.length; shown > 0; shown--) {
    const list = wallets.slice(0, shown).map((w) => who(w, names)).join(", ");
    const rest = wallets.length - shown;
    const m = build(rest ? `${list} and ${rest} more` : list);
    if (visibleLength(m.text) <= CAPTION_LIMIT) return m;
  }
  return build(`${wallets.length} members`);
}

/** ₦ per USDC from CoinGecko, or null when it couldn't be fetched (we then say so). */
export type NgnRate = { ngnPerUsdc: number; asOf: Date } | null;

const msg = (text: string, buttons: Button[] = []): Message => ({ text, buttons });

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function shortWallet(wallet: string): string {
  return wallet.length > 10 ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : wallet;
}

/** "@ada" for linked users with a username, otherwise a short wallet. */
export function who(wallet: string, names: Map<string, string>): string {
  const u = names.get(wallet);
  return u ? `@${esc(u)}` : `<code>${shortWallet(wallet)}</code>`;
}

/** "10.00 USDC (≈ ₦13,555.20)", or says the ₦ value is unavailable. */
export function money(baseUnits: bigint, rate: NgnRate): string {
  const usdc = formatUsdcWithUnit(baseUnits);
  if (!rate) return `${usdc} (₦ value unavailable right now)`;
  return `${usdc} (≈ ${formatNgn(usdcToNgn(baseUnits, rate.ngnPerUsdc))})`;
}

/** Attribution line, shown whenever a ₦ value from CoinGecko is shown. */
export function rateFooter(rate: NgnRate): string {
  if (!rate) return "";
  // COINGECKO_ATTRIBUTION.text is "Data provided by CoinGecko"; the name itself is the link.
  const lead = COINGECKO_ATTRIBUTION.text.replace(/CoinGecko$/, "");
  return `\n\n<i>₦ ${esc(formatRateAsOf(rate.asOf))} · ${esc(lead)}<a href="${COINGECKO_ATTRIBUTION.url}">CoinGecko</a></i>`;
}

export const WEEK_SECONDS = 7 * 24 * 60 * 60;
export const MONTH_SECONDS = 30 * 24 * 60 * 60;

export function periodText(seconds: number): string {
  if (seconds === WEEK_SECONDS) return "every week";
  if (seconds === MONTH_SECONDS) return "every month";
  if (seconds % 86400 === 0) return `every ${seconds / 86400} days`;
  return `every ${Math.round(seconds / 3600)} hours`;
}

const circleName = (name: string | null) => (name ? `<b>${esc(name)}</b>` : "your circle");

const TEST_TOKEN_NOTE = "\n🧪 <i>Test circle: it uses devnet test tokens, not real USDC.</i>";

// ---------- general ----------

export const HELP = msg(
  [
    "<b>Kolopot</b> runs your group's savings circle (ajo / esusu).",
    "Everyone puts in the same amount each round. The whole pot goes to one member each round, in the order people joined. The money sits in a program on Solana, not with a person, so nobody can run off with it.",
    "",
    "<b>Commands</b>",
    "/start: link your wallet (in a private chat with me)",
    "/newcircle <i>name amount members weekly|monthly</i>: start a circle in this group",
    "   e.g. <code>/newcircle Friends 10 5 weekly</code>",
    "/attach <i>circle</i>: bring a circle you started on the website into this group",
    "/join: take a seat in this group's circle",
    "/pay: pay your share for this round",
    "/status: who has paid and whose turn it is",
    "/card: a picture of the circle's status to save and share",
    "/faucet: get free test money (100 test USDC, plus test cNGN for naira circles) for trying Kolopot (devnet only)",
    "/help: this message",
    "",
    "No Telegram? Everything also works on the website: start a circle, share the invite link, pay and release the pot from your phone.",
  ].join("\n"),
);

export const ERROR = msg("Sorry, something went wrong on our side. Please try again in a minute.");

export const GROUP_ONLY = msg("Please use this command in your group chat, not here.");

export function welcome(input: { linkedWallet: string | null; linkUrl: string }): Message {
  const intro =
    "Welcome to <b>Kolopot</b> 👋\n\nKolopot runs your savings circle (ajo / esusu) right in your Telegram group. Everyone puts in the same amount each round, and the whole pot goes to one member, in turn. The money is held by a program on Solana, not by a person.";
  if (input.linkedWallet) {
    return msg(
      `${intro}\n\nYour wallet <code>${shortWallet(input.linkedWallet)}</code> is linked. You're all set: go back to your group and use /join or /pay.\n\nWant to use a different wallet? Tap below (the link works for 10 minutes).`,
      [{ text: "Link a different wallet", url: input.linkUrl }],
    );
  }
  return msg(
    `${intro}\n\n<b>Step 1:</b> link your wallet (Phantom or Solflare). It's free and takes a few seconds. The link works for 10 minutes.`,
    [{ text: "Link your wallet", url: input.linkUrl }],
  );
}

export function walletLinked(input: { wallet: string; faucet: boolean }): Message {
  return msg(
    `✅ Your wallet <code>${shortWallet(input.wallet)}</code> is now linked to your Telegram account.\n\nGo back to your group and use /join to take a seat, or /pay when it's your round.` +
      (input.faucet ? "\nTrying it out? Send /faucet to get 100 test USDC." : ""),
  );
}

export function startInGroup(botUsername: string): Message {
  return msg("Hi! To link your wallet, open a private chat with me and tap Start.", [
    { text: "Open a private chat", url: `https://t.me/${botUsername}?start=link` },
  ]);
}

export function needLinkedWallet(botUsername: string): Message {
  return msg("You need to link your wallet first. Open a private chat with me and tap Start: it takes a few seconds.", [
    { text: "Link your wallet", url: `https://t.me/${botUsername}?start=link` },
  ]);
}

export const NO_CIRCLE_IN_CHAT = msg(
  "This group doesn't have a circle yet. Start one with:\n<code>/newcircle Friends 10 5 weekly</code>\n(name, USDC each per round, number of members, weekly or monthly)",
);

// ---------- /newcircle ----------

export const NEWCIRCLE_USAGE = msg(
  [
    "To start a circle, send:",
    "<code>/newcircle &lt;name&gt; &lt;amount&gt; &lt;members&gt; &lt;weekly|monthly&gt;</code>",
    "",
    "Example: <code>/newcircle Friends 10 5 weekly</code>",
    "That's a circle called Friends where 5 people each put in 10 USDC every week.",
  ].join("\n"),
);

export function newCircleGuided(input: { adminName: string; createUrl: string }): Message {
  return msg(
    [
      "Let's start a savings circle for this group 🎉",
      "",
      `${esc(input.adminName)}, tap below to choose the name, how much each person pays (in naira or USDC), how many people, and how often. Then everyone can use /join.`,
      "",
      "<i>Shortcut for later: <code>/newcircle Friends 10 5 weekly</code></i>",
    ].join("\n"),
    [{ text: "Create a circle", url: input.createUrl }],
  );
}

export function newCircleInvalid(problem: string): Message {
  return msg(`${esc(problem)}\n\n${NEWCIRCLE_USAGE.text}`);
}

export function circleAlreadyRunning(name: string | null): Message {
  return msg(
    `This group already has a circle running (${circleName(name)}). Use /status to see it. You can start a new one once it's finished.`,
  );
}

export function newCircleReady(input: {
  name: string;
  amount: bigint;
  members: number;
  periodSeconds: number;
  adminName: string;
  createUrl: string;
  rate: NgnRate;
}): Message {
  const pot = input.amount * BigInt(input.members);
  return msg(
    [
      `New circle: <b>${esc(input.name)}</b>`,
      `• Each member puts in ${money(input.amount, input.rate)} ${periodText(input.periodSeconds)}`,
      `• ${input.members} members, so ${input.members} rounds`,
      `• Each round, one member gets the pot: ${money(pot, input.rate)}`,
      "",
      `${esc(input.adminName)}, tap below to create it with your wallet. Then everyone can use /join.`,
    ].join("\n") + rateFooter(input.rate),
    [{ text: "Create the circle", url: input.createUrl }],
  );
}

// ---------- /join ----------

export function joinInvite(input: { name: string | null; circle: CircleView; joinUrl: string; rate: NgnRate }): Message {
  const c = input.circle;
  return msg(
    [
      `Join ${circleName(input.name)}`,
      `• You'll put in ${money(c.contributionAmount, input.rate)} ${periodText(c.periodSeconds)}`,
      `• When it's your turn, you get the pot: ${money(c.potSize, input.rate)}`,
      `• Seats left: ${c.seatsLeft} of ${c.maxMembers}. Turns go in the order people join.`,
      "",
      "Tap below to take your seat with your linked wallet.",
    ].join("\n") + rateFooter(input.rate),
    [{ text: "Join the circle", url: input.joinUrl }],
  );
}

export function joinNotOpen(circle: CircleView): Message {
  if (circle.status === "completed") return msg("This circle has finished, so it can't take new members.");
  return msg(`This circle is full (${circle.members.length} of ${circle.maxMembers}) and has already started.`);
}

export const ALREADY_MEMBER = msg("You're already in this circle 👍 Use /status in the group to see where things are.");

export const JOIN_SENT_TO_DM = msg("I've sent you a private message with your join link 📩");

export function openDmFirst(botUsername: string, chatId: number): Message {
  return msg("I can't message you privately yet. Tap below, press Start, and I'll send your join link.", [
    { text: "Get my join link", url: `https://t.me/${botUsername}?start=join_${chatId}` },
  ]);
}

export function linkThenJoin(linkUrl: string): Message {
  return msg(
    "Before you can join, link your wallet. It's free and takes a few seconds. The link works for 10 minutes.\n\nWhen you're done, send /join in the group again.",
    [{ text: "Link your wallet", url: linkUrl }],
  );
}

// ---------- /pay ----------

export function payPrompt(input: {
  name: string | null;
  circle: CircleView;
  payUrl: string;
  solanaPayUrl: string;
  rate: NgnRate;
  testToken: boolean;
}): Message {
  const c = input.circle;
  return payMessage(
    `💸 Pay round ${c.currentRound + 1} of ${c.totalRounds} for ${circleName(input.name)}\nYour share: ${money(c.contributionAmount, input.rate)}`,
    input,
  );
}

export function alreadyPaid(input: { name: string | null; circle: CircleView; names: Map<string, string> }): Message {
  const c = input.circle;
  const waiting = c.waitingOn.map((w) => who(w, input.names)).join(", ");
  return msg(
    `You've already paid round ${c.currentRound + 1} of ${circleName(input.name)} ✅` +
      (waiting ? `\nStill waiting on: ${waiting}` : "\nEveryone has paid: the pot can be released."),
  );
}

export function payNotActive(circle: CircleView): Message {
  if (circle.status === "open") {
    return msg(
      `The circle hasn't started yet: ${circle.members.length} of ${circle.maxMembers} seats taken. Payments start once it's full.`,
    );
  }
  return msg("This circle has finished: every member has had their turn. 🎉");
}

export const NOT_A_MEMBER = msg("You're not a member of this circle. Use /join to take a seat while there are seats left.");

export const NO_CIRCLES_FOR_YOU = msg("You're not in any circle yet. In your group, use /join to take a seat.");

export function linkThenPay(linkUrl: string): Message {
  return msg("First, link your wallet. It takes a few seconds and the link works for 10 minutes. Then send /pay again.", [
    { text: "Link your wallet", url: linkUrl },
  ]);
}

// ---------- /status ----------

export function status(input: {
  name: string | null;
  circle: CircleView;
  names: Map<string, string>;
  rate: NgnRate;
  dashboardUrl: string;
  testToken: boolean;
}): Message {
  const c = input.circle;
  const w = (wallet: string) => who(wallet, input.names);
  const lines: string[] = [`${circleName(input.name)}`];

  if (c.status === "open") {
    lines.push(
      `Waiting for members: ${c.members.length} of ${c.maxMembers} joined (${c.seatsLeft} ${c.seatsLeft === 1 ? "seat" : "seats"} left). Use /join to take a seat.`,
    );
    lines.push(`Each member will put in ${money(c.contributionAmount, input.rate)} ${periodText(c.periodSeconds)}.`);
    if (c.members.length) {
      lines.push("", "<b>Turn order so far</b>");
      c.members.forEach((m) => lines.push(`${m.slot + 1}. ${w(m.wallet)}`));
    }
  } else if (c.status === "active") {
    const paid = c.members.filter((m) => m.paid).length;
    lines.push(`Round <b>${c.currentRound + 1} of ${c.totalRounds}</b> · ${paid} of ${c.members.length} paid`);
    lines.push(`Pot this round: ${money(c.potSize, input.rate)}`);
    if (c.nextRecipient) lines.push(`Their turn: ${w(c.nextRecipient)} 🎯`);
    lines.push("");
    for (const m of c.members) {
      const mark = m.paid ? "✅ paid" : "⏳ waiting";
      const tag = m.received ? " (had their turn)" : m.isNextRecipient ? " (gets this pot)" : "";
      lines.push(`${m.slot + 1}. ${w(m.wallet)}: ${mark}${tag}`);
    }
    lines.push("");
    lines.push(
      c.roundComplete
        ? "Everyone has paid 🎉 Anyone can release the pot from the dashboard."
        : `Waiting on: ${c.waitingOn.map(w).join(", ")}. Use /pay to pay your share.`,
    );
  } else {
    lines.push(`Finished ✅ All ${c.totalRounds} rounds are done and every member has had their turn.`);
  }

  return msg(lines.join("\n") + (input.testToken ? TEST_TOKEN_NOTE : "") + rateFooter(input.rate), [
    { text: "Open the dashboard", url: input.dashboardUrl },
  ]);
}

// ---------- /card ----------

/** Caption under the status picture. */
export function cardCaption(input: { name: string | null; dashboardUrl: string; valueUrl: string }): string {
  return (
    `${circleName(input.name)} right now. Save the picture to share it anywhere, e.g. in WhatsApp.\n` +
    `<a href="${esc(input.dashboardUrl)}">Live dashboard</a> · <a href="${esc(input.valueUrl)}">Pot in dollars and naira</a>\n` +
    `<i>${esc(COINGECKO_ATTRIBUTION.text.replace(/CoinGecko$/, ""))}<a href="${COINGECKO_ATTRIBUTION.url}">CoinGecko</a></i>`
  );
}

/** When the picture can't be sent (local dev, or Telegram couldn't fetch it). */
export function cardAsLink(input: { name: string | null; imageUrl: string; dashboardUrl: string }): Message {
  return msg(`Here's the status picture for ${circleName(input.name)}. Open it, then save it to share anywhere.`, [
    { text: "Open the picture", url: input.imageUrl },
    { text: "Open the dashboard", url: input.dashboardUrl },
  ]);
}

// ---------- notifications (sent by the web app after it checks the chain) ----------

export function contributionNotice(input: {
  name: string | null;
  circle: CircleView;
  payer: string;
  names: Map<string, string>;
}): Message {
  const c = input.circle;
  const paid = c.members.filter((m) => m.paid).length;
  const waiting = c.waitingOn.map((x) => who(x, input.names)).join(", ");
  return msg(
    `✅ ${who(input.payer, input.names)} paid round ${c.currentRound + 1} of ${circleName(input.name)} (${paid} of ${c.members.length} paid).` +
      (waiting ? `\nStill waiting on: ${waiting}` : ""),
  );
}

export function roundCompleteNotice(input: {
  name: string | null;
  circle: CircleView;
  names: Map<string, string>;
  rate: NgnRate;
  releaseUrl: string;
}): Message {
  const c = input.circle;
  const to = c.nextRecipient ? who(c.nextRecipient, input.names) : "this round's member";
  return msg(
    `🎉 Everyone has paid round ${c.currentRound + 1} of ${circleName(input.name)}!\nThe pot of ${money(c.potSize, input.rate)} is ready for ${to}. Anyone can release it.` +
      rateFooter(input.rate),
    [{ text: "Release the pot", url: input.releaseUrl }],
  );
}

export function payoutNotice(input: {
  name: string | null;
  circle: CircleView;
  /** The round that was paid out (0-based) and who received it, from the confirmed payout. */
  paidRound: number;
  recipient: string;
  amount: bigint;
  names: Map<string, string>;
  rate: NgnRate;
  dashboardUrl: string;
}): Message {
  const c = input.circle;
  const head = `💰 Round ${input.paidRound + 1} is done: ${who(input.recipient, input.names)} received the pot of ${money(input.amount, input.rate)}.`;
  const next =
    c.status === "completed"
      ? `\n\nThat was the last round. ${circleName(input.name)} is complete: every member has had their turn. 🎊`
      : `\n\nRound ${c.currentRound + 1} of ${c.totalRounds} starts now. Next turn: ${c.nextRecipient ? who(c.nextRecipient, input.names) : "-"}. Use /pay to pay your share.`;
  return msg(head + next + rateFooter(input.rate), [{ text: "Open the dashboard", url: input.dashboardUrl }]);
}

export function reminderNotice(input: {
  name: string | null;
  circle: CircleView;
  names: Map<string, string>;
  rate: NgnRate;
  payUrl: string;
  solanaPayUrl: string;
  testToken: boolean;
}): Message {
  const c = input.circle;
  return fitWaiting(
    (waiting) =>
      payMessage(
        `⏰ Reminder: round ${c.currentRound + 1} of ${circleName(input.name)} is still waiting on ${waiting}.\nEach share is ${money(c.contributionAmount, input.rate)}. The pot goes out once everyone has paid.`,
        input,
      ),
    c.waitingOn,
    input.names,
  );
}

export function circleCreatedNotice(input: { name: string | null; circle: CircleView; rate: NgnRate; testToken: boolean }): Message {
  const c = input.circle;
  return msg(
    [
      `🆕 ${circleName(input.name)} is ready!`,
      `• Each member puts in ${money(c.contributionAmount, input.rate)} ${periodText(c.periodSeconds)}`,
      `• ${c.maxMembers} seats, so ${c.maxMembers} rounds. Each round one member gets the pot: ${money(c.potSize, input.rate)}`,
      "• Turns go in the order people join.",
      "",
      "Send /join to take your seat.",
    ].join("\n") +
      (input.testToken ? TEST_TOKEN_NOTE : "") +
      rateFooter(input.rate),
  );
}

export function memberJoinedNotice(input: {
  name: string | null;
  circle: CircleView;
  member: string;
  slot: number;
  names: Map<string, string>;
  rate: NgnRate;
  payUrl: string;
  solanaPayUrl: string;
  testToken: boolean;
}): Message {
  const c = input.circle;
  const head = `🪑 ${who(input.member, input.names)} took seat ${input.slot + 1} of ${c.maxMembers} in ${circleName(input.name)}.`;
  if (c.status === "open") {
    return msg(`${head}\n${c.seatsLeft} ${c.seatsLeft === 1 ? "seat" : "seats"} left. Send /join to take one.`);
  }
  const first = c.nextRecipient ? who(c.nextRecipient, input.names) : "the first member";
  return payMessage(
    `${head}\n\n🚀 The circle is full and round 1 of ${c.totalRounds} has started! Everyone pays ${money(c.contributionAmount, input.rate)}. The first pot goes to ${first}.`,
    input,
  );
}

// ---------- /faucet (devnet only) ----------

export const FAUCET_DISABLED = msg("Test USDC is only available on the devnet test version of Kolopot.");

export const FAUCET_WORKING = msg("Sending you 100 test USDC… ⏳");

export function faucetDone(input: {
  amount: bigint;
  solTopUpLamports: number;
  wallet: string;
  explorerUrl: string;
  cngnAmount?: bigint;
}): Message {
  const cngn = input.cngnAmount && input.cngnAmount > 0n ? ` and ${formatTokenAmount(input.cngnAmount, "cngn")}` : "";
  const sol = input.solTopUpLamports > 0 ? ` I also sent ${input.solTopUpLamports / 1e9} devnet SOL so you can pay network fees.` : "";
  return msg(
    `✅ Sent ${formatUsdcWithUnit(input.amount)}${cngn} (test tokens) to <code>${shortWallet(input.wallet)}</code>.${sol}\n` +
      "🧪 <i>These are devnet test tokens with no real value.</i>",
    [{ text: "See it on Solana Explorer", url: input.explorerUrl }],
  );
}

export function faucetRefused(message: string, nextClaimAt?: Date): Message {
  const when = nextClaimAt
    ? ` You can get more after ${nextClaimAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })} (Lagos time).`
    : "";
  return msg(`${esc(message)}${esc(when)}`);
}

export function linkThenFaucet(linkUrl: string): Message {
  return msg("First, link your wallet. It takes a few seconds and the link works for 10 minutes. Then send /faucet again.", [
    { text: "Link your wallet", url: linkUrl },
  ]);
}

// ---------- dev tools ----------

export function devDetached(name: string | null): Message {
  return msg(
    `Detached ${circleName(name)} from this group (dev only). The circle and any money in it stay on-chain; the group just stops using it.\n\nStart a new one with /newcircle.`,
  );
}

export const DEVATTACH_USAGE = msg(
  "Dev only. Attach an existing devnet circle to this group:\n<code>/devattach &lt;circle address&gt; [name]</code>",
);

// ---------- /attach ----------

export const ATTACH_USAGE = msg(
  "Send <code>/attach</code> followed by your circle's address or link, e.g. <code>/attach https://…/c/ABC…</code>. You'll find it on the circle's page or in My circles on the website.",
);
export const ATTACH_NOT_FOUND = msg("I couldn't find a Kolopot circle at that address.");
export const ATTACH_NOT_ADMIN = msg(
  "Only the person who started this circle can bring it into a group. Link the wallet that created it (send /start to me in a private chat), then try again.",
);
export const ATTACH_WRONG_TOKEN = msg("This circle doesn't save in USDC, so it can't be added to a group yet. It still works on the website.");
export const ATTACH_FINISHED = msg("This circle has already finished, so there's nothing to follow in a group.");
export const ATTACH_OTHER_GROUP = msg("This circle is already attached to another group.");

export function circleAttached(input: { name: string | null; circle: CircleView; dashboardUrl: string; joinUrl: string }): Message {
  const c = input.circle;
  const where =
    c.status === "open"
      ? `${c.members.length} of ${c.maxMembers} seats taken. Members can send /join here, or use the invite link.`
      : `Round ${c.currentRound + 1} of ${c.totalRounds}. I'll post payments here and remind people who haven't paid.`;
  return msg(`${input.name ? `<b>${esc(input.name)}</b>` : "Your circle"} is now linked to this group ✅\n\n${where}\nUse /status any time.`, [
    c.status === "open" ? { text: "Take a seat", url: input.joinUrl } : { text: "Open the circle", url: input.dashboardUrl },
  ]);
}
