// Web links the bot hands out, signed /newcircle links, and parsing of /newcircle arguments.
import { createHmac, timingSafeEqual } from "node:crypto";
import { MAX_MEMBERS, MIN_MEMBERS, parseUsdc } from "@kolopot/core";
import { PublicKey } from "@solana/web3.js";
import { MONTH_SECONDS, WEEK_SECONDS } from "./messages";

/** What /newcircle hands to the create page. */
export interface CreateLinkParams {
  name: string;
  amount: bigint;
  members: number;
  periodSeconds: number;
  /** Group chat where /newcircle was sent. */
  chatId: number;
  /** Telegram user who sent it. */
  createdBy: number;
  /** That user's linked wallet when they sent it: the only wallet allowed to be the admin. */
  wallet: string;
}

/** Create links work for 24 hours. */
export const CREATE_LINK_TTL_SECONDS = 24 * 60 * 60;

// /newcircle links are signed with a key derived from the bot token (HMAC), so the confirm
// route can tell that *this bot* issued the link to `createdBy` in `chatId` with exactly these
// parameters. Without it, anyone could hand-edit chat/by in the URL and attach a circle to
// someone else's group. The key never leaves the server.
const createKey = (botToken: string) => createHmac("sha256", botToken).update("kolopot:create-link:v1").digest();

const canonical = (p: CreateLinkParams, exp: number) =>
  JSON.stringify(["v1", p.name, p.amount.toString(), p.members, p.periodSeconds, p.chatId, p.createdBy, p.wallet, exp]);

export function signCreateLink(p: CreateLinkParams, exp: number, botToken: string): string {
  return createHmac("sha256", createKey(botToken)).update(canonical(p, exp)).digest("base64url");
}

export type VerifiedCreateLink =
  | { ok: true; value: CreateLinkParams; expiresAt: Date }
  | { ok: false; reason: "invalid" | "expired" | "bad_signature" };

const int = (v: string | null) => (v !== null && /^-?\d+$/.test(v) ? Number(v) : NaN);

/** Check a /create query string: every field present and sane, signature valid, not expired. */
export function verifyCreateLink(query: URLSearchParams, botToken: string, now: Date = new Date()): VerifiedCreateLink {
  const name = query.get("name") ?? "";
  const amountText = query.get("amount") ?? "";
  const members = int(query.get("members"));
  const periodSeconds = int(query.get("period"));
  const chatId = int(query.get("chat"));
  const createdBy = int(query.get("by"));
  const wallet = query.get("wallet") ?? "";
  const exp = int(query.get("exp"));
  const sig = query.get("sig") ?? "";

  let validWallet = false;
  try {
    validWallet = new PublicKey(wallet).toBase58() === wallet;
  } catch {
    validWallet = false;
  }
  const amount = /^\d{1,19}$/.test(amountText) ? BigInt(amountText) : 0n;
  if (
    !name ||
    name.length > MAX_NAME_LENGTH ||
    amount <= 0n ||
    amount > MAX_AMOUNT_USDC ||
    !(members >= MIN_MEMBERS && members <= MAX_MEMBERS) ||
    !(periodSeconds > 0) ||
    !Number.isSafeInteger(chatId) ||
    chatId === 0 ||
    !(Number.isSafeInteger(createdBy) && createdBy > 0) ||
    !validWallet ||
    !Number.isSafeInteger(exp) ||
    !sig
  ) {
    return { ok: false, reason: "invalid" };
  }

  const value: CreateLinkParams = { name, amount, members, periodSeconds, chatId, createdBy, wallet };
  const expected = Buffer.from(signCreateLink(value, exp, botToken));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "bad_signature" };
  if (exp * 1000 <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, value, expiresAt: new Date(exp * 1000) };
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
  if (amount <= 0n) return { ok: false, problem: "The amount must be more than 0." };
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
