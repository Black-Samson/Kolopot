// Web links the bot hands out, signed /newcircle links, and parsing of /newcircle arguments.
import { createHmac, timingSafeEqual } from "node:crypto";
import { MAX_MEMBERS, MIN_CONTRIBUTION_USDC, MIN_MEMBERS, parseUsdc } from "@kolopot/core";
import { PublicKey } from "@solana/web3.js";
import { MONTH_SECONDS, WEEK_SECONDS } from "./messages";
export { phantomBrowseLink } from "./phantom";

/** A circle's settings, as the admin chose them. `amount` is per member per round, in USDC base units. */
export interface CircleSettings {
  name: string;
  amount: bigint;
  members: number;
  periodSeconds: number;
}

/** Who may create the circle, and for which group. */
export interface CreateLinkSubject {
  /** Group chat where /newcircle was sent. */
  chatId: number;
  /** Telegram user who sent it. */
  createdBy: number;
  /** That user's linked wallet when they sent it: the only wallet allowed to be the admin. */
  wallet: string;
}

/** Typed shortcut (`/newcircle Friends 10 5 weekly`): settings fixed in the link. */
export type CreateLinkParams = CreateLinkSubject & CircleSettings;

/** Create links work for 24 hours. */
export const CREATE_LINK_TTL_SECONDS = 24 * 60 * 60;

// /newcircle links are signed with a key derived from the bot token (HMAC), so the server can
// tell that *this bot* issued the link to `createdBy` in `chatId`. Without it, anyone could
// hand-edit chat/by in the URL and attach a circle to someone else's group.
// Two kinds:
//   - preset: the typed shortcut; the signature also covers name/amount/members/period;
//   - form:   `/newcircle` alone; the signature covers only who/where, and the admin picks the
//             settings on the page. The server validates them with validateCircleSettings().
const createKey = (botToken: string) => createHmac("sha256", botToken).update("kolopot:create-link:v1").digest();

const canonicalPreset = (p: CreateLinkParams, exp: number) =>
  JSON.stringify(["v1", p.name, p.amount.toString(), p.members, p.periodSeconds, p.chatId, p.createdBy, p.wallet, exp]);
const canonicalForm = (p: CreateLinkSubject, exp: number) => JSON.stringify(["v1-form", p.chatId, p.createdBy, p.wallet, exp]);

const hmac = (text: string, botToken: string) => createHmac("sha256", createKey(botToken)).update(text).digest("base64url");

export function signCreateLink(p: CreateLinkParams, exp: number, botToken: string): string {
  return hmac(canonicalPreset(p, exp), botToken);
}

export function signCreateFormLink(p: CreateLinkSubject, exp: number, botToken: string): string {
  return hmac(canonicalForm(p, exp), botToken);
}

export type VerifiedCreateLink =
  | { ok: true; value: CreateLinkSubject; preset: CircleSettings | null; expiresAt: Date }
  | { ok: false; reason: "invalid" | "expired" | "bad_signature" };

const int = (v: string | null) => (v !== null && /^-?\d+$/.test(v) ? Number(v) : NaN);

const isWallet = (wallet: string) => {
  try {
    return new PublicKey(wallet).toBase58() === wallet;
  } catch {
    return false;
  }
};

/**
 * Plain-English problem with these settings, or null if they're fine. Same rules as the typed
 * /newcircle: name 1-32 characters, 0.50 to 1,000,000 USDC in whole cents, 2-20 members,
 * weekly or monthly.
 */
export function validateCircleSettings(s: CircleSettings): string | null {
  const name = s.name.trim();
  if (!name) return "Give the circle a name.";
  if (name.length > MAX_NAME_LENGTH) return `The name can be at most ${MAX_NAME_LENGTH} characters.`;
  if (s.amount < MIN_CONTRIBUTION_USDC) return "Each person needs to pay at least 0.50 USDC per round.";
  if (s.amount > MAX_AMOUNT_USDC) return "That amount is too large.";
  if (s.amount % 10_000n !== 0n) return "Use at most 2 decimal places for the USDC amount.";
  if (!Number.isInteger(s.members) || s.members < MIN_MEMBERS || s.members > MAX_MEMBERS) {
    return `A circle needs between ${MIN_MEMBERS} and ${MAX_MEMBERS} members.`;
  }
  if (s.periodSeconds !== WEEK_SECONDS && s.periodSeconds !== MONTH_SECONDS) return "Choose weekly or monthly.";
  return null;
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Check a /create query string: fields present and sane, signature valid, not expired. */
export function verifyCreateLink(query: URLSearchParams, botToken: string, now: Date = new Date()): VerifiedCreateLink {
  const chatId = int(query.get("chat"));
  const createdBy = int(query.get("by"));
  const wallet = query.get("wallet") ?? "";
  const exp = int(query.get("exp"));
  const sig = query.get("sig") ?? "";
  if (
    !Number.isSafeInteger(chatId) ||
    chatId === 0 ||
    !(Number.isSafeInteger(createdBy) && createdBy > 0) ||
    !isWallet(wallet) ||
    !Number.isSafeInteger(exp) ||
    !sig
  ) {
    return { ok: false, reason: "invalid" };
  }
  const subject: CreateLinkSubject = { chatId, createdBy, wallet };

  let preset: CircleSettings | null = null;
  if (query.has("name")) {
    const amountText = query.get("amount") ?? "";
    preset = {
      name: query.get("name") ?? "",
      amount: /^\d{1,19}$/.test(amountText) ? BigInt(amountText) : 0n,
      members: int(query.get("members")),
      periodSeconds: int(query.get("period")),
    };
    if (validateCircleSettings(preset)) return { ok: false, reason: "invalid" };
    if (!same(sig, signCreateLink({ ...subject, ...preset }, exp, botToken))) return { ok: false, reason: "bad_signature" };
  } else if (!same(sig, signCreateFormLink(subject, exp, botToken))) {
    return { ok: false, reason: "bad_signature" };
  }
  if (exp * 1000 <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, value: subject, preset, expiresAt: new Date(exp * 1000) };
}

export interface WebLinkOptions {
  /** Needed for create links (they're signed). */
  botToken?: string;
  now?: () => Date;
}

export function webLinks(webUrl: string, opts: WebLinkOptions = {}) {
  const base = webUrl.replace(/\/+$/, "");
  const q = (params: Record<string, string>) => new URLSearchParams(params).toString();
  return {
    link: (nonce: string) => `${base}/link?${q({ nonce })}`,
    /**
     * Solana Pay transaction request for paying a share. No query string, so per the spec the
     * link needs no extra encoding. The server adds a fresh reference key to each transaction.
     */
    solanaPay: (circle: string) => `solana:${base}/api/pay/${circle}`,
    /** Guided form: /newcircle with no arguments. */
    createForm: (p: CreateLinkSubject) => {
      if (!opts.botToken) throw new Error("webLinks: botToken is required to sign create links");
      const exp = Math.floor((opts.now?.() ?? new Date()).getTime() / 1000) + CREATE_LINK_TTL_SECONDS;
      return `${base}/create?${q({
        chat: String(p.chatId),
        by: String(p.createdBy),
        wallet: p.wallet,
        exp: String(exp),
        sig: signCreateFormLink(p, exp, opts.botToken),
      })}`;
    },
    /** Typed shortcut: settings fixed in the (signed) link. */
    create: (p: CreateLinkParams) => {
      if (!opts.botToken) throw new Error("webLinks: botToken is required to sign create links");
      const exp = Math.floor((opts.now?.() ?? new Date()).getTime() / 1000) + CREATE_LINK_TTL_SECONDS;
      return `${base}/create?${q({
        name: p.name,
        amount: p.amount.toString(),
        members: String(p.members),
        period: String(p.periodSeconds),
        chat: String(p.chatId),
        by: String(p.createdBy),
        wallet: p.wallet,
        exp: String(exp),
        sig: signCreateLink(p, exp, opts.botToken),
      })}`;
    },
    dashboard: (circle: string) => `${base}/c/${circle}`,
    value: (circle: string) => `${base}/c/${circle}/value`,
    /** PNG status card. `v` makes each URL new, so Telegram fetches the current state. */
    statusImage: (circle: string, v: number) => `${base}/api/og/status/${circle}?${q({ v: String(v) })}`,
    join: (circle: string) => `${base}/c/${circle}/join`,
    pay: (circle: string) => `${base}/c/${circle}/pay`,
  };
}

export type WebLinks = ReturnType<typeof webLinks>;

/**
 * Telegram refuses URL buttons that point at localhost or a bare IP ("Wrong HTTP URL").
 * For those (local dev) the bot puts the links in the message text instead.
 */
export function canUseUrlButtons(webUrl: string): boolean {
  try {
    const { hostname, protocol } = new URL(webUrl);
    if (protocol !== "https:" && protocol !== "http:") return false;
    if (hostname === "localhost" || hostname.endsWith(".localhost")) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(hostname) || hostname.startsWith("[")) return false;
    return hostname.includes(".");
  } catch {
    return false;
  }
}

export const MAX_AMOUNT_USDC = 1_000_000n * 1_000_000n; // 1,000,000 USDC in base units
export const MAX_NAME_LENGTH = 32;

export type NewCircleArgs = { name: string; amount: bigint; members: number; periodSeconds: number };

/**
 * "/newcircle <name> <amount> <members> <weekly|monthly>". The name may contain spaces:
 * the last three words are amount, members and period.
 */
export function parseNewCircleArgs(raw: string): { ok: true; value: NewCircleArgs } | { ok: false; problem: string | null } {
  const parts = raw.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { ok: false, problem: null };
  if (parts.length < 4) return { ok: false, problem: "That's missing something." };

  const periodWord = parts.at(-1)!.toLowerCase();
  const membersWord = parts.at(-2)!;
  const amountWord = parts.at(-3)!.replace(/^\$/, "");
  const name = parts.slice(0, -3).join(" ");

  if (name.length > MAX_NAME_LENGTH) return { ok: false, problem: `The name can be at most ${MAX_NAME_LENGTH} characters.` };

  let amount: bigint;
  try {
    amount = parseUsdc(amountWord);
  } catch {
    return { ok: false, problem: `"${amountWord}" isn't an amount. Use a number like 10 or 12.50.` };
  }
  if (/\.\d{3,}$/.test(amountWord)) return { ok: false, problem: "Use at most 2 decimal places for the amount." };
  if (amount < MIN_CONTRIBUTION_USDC) return { ok: false, problem: "Each person needs to pay at least 0.50 USDC per round." };
  if (amount > MAX_AMOUNT_USDC) return { ok: false, problem: "That amount is too large." };

  if (!/^\d+$/.test(membersWord)) return { ok: false, problem: `"${membersWord}" isn't a number of members.` };
  const members = Number(membersWord);
  if (members < MIN_MEMBERS || members > MAX_MEMBERS) {
    return { ok: false, problem: `A circle needs between ${MIN_MEMBERS} and ${MAX_MEMBERS} members.` };
  }

  const periodSeconds = periodWord === "weekly" ? WEEK_SECONDS : periodWord === "monthly" ? MONTH_SECONDS : null;
  if (periodSeconds === null) return { ok: false, problem: 'The last word must be "weekly" or "monthly".' };

  return { ok: true, value: { name, amount, members, periodSeconds } };
}
