// Web links the bot hands out, and parsing of /newcircle arguments. Pure functions.
import { MAX_MEMBERS, MIN_MEMBERS, parseUsdc } from "@kolopot/core";
import { MONTH_SECONDS, WEEK_SECONDS } from "./messages";

export function webLinks(webUrl: string) {
  const base = webUrl.replace(/\/+$/, "");
  const q = (params: Record<string, string>) => new URLSearchParams(params).toString();
  return {
    link: (nonce: string) => `${base}/link?${q({ nonce })}`,
    create: (p: {
      name: string;
      amount: bigint;
      members: number;
      periodSeconds: number;
      chatId: number;
      createdBy: number;
      wallet: string;
    }) =>
      `${base}/create?${q({
        name: p.name,
        amount: p.amount.toString(),
        members: String(p.members),
        period: String(p.periodSeconds),
        chat: String(p.chatId),
        by: String(p.createdBy),
        wallet: p.wallet,
      })}`,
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
