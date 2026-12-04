// Telegram user <-> Solana wallet linking.
//
// 1. The bot calls createLinkNonce(telegramUserId) and sends the user a link with the nonce.
// 2. The web page asks the wallet to sign linkMessage(nonce) (signMessage, no transaction, no fee).
// 3. The server calls verifyAndLink({ nonce, wallet, signature }): the ed25519 signature proves
//    the user controls the wallet; the nonce (single use, 10 minutes) ties it to their Telegram id.
//
// Chat-agnostic: nothing here knows about Telegram beyond storing its numeric user id.
import { randomBytes } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { z } from "zod";
import { getSupabase } from "./cache";

export const LINK_NONCE_TTL_MS = 10 * 60 * 1000;

// ---------- Storage ----------

export interface NonceRow {
  telegramUserId: number;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface LinkStore {
  insertNonce(nonce: string, telegramUserId: number, expiresAt: Date): Promise<void>;
  getNonce(nonce: string): Promise<NonceRow | null>;
  /** Mark used only if still unused and unexpired at `now`. Returns false if someone beat us to it. */
  consumeNonce(nonce: string, now: Date): Promise<boolean>;
  /** Telegram user id that already owns this wallet, or null. */
  findUserByWallet(wallet: string): Promise<number | null>;
  /** Create or update the user's row with this wallet (replaces any wallet they linked before). */
  saveLink(telegramUserId: number, wallet: string, linkedAt: Date): Promise<void>;
  getWallet(telegramUserId: number): Promise<string | null>;
}

/** Thrown by a store when the wallet is already linked to someone else (unique violation). */
export class WalletTakenError extends Error {}

export function createMemoryLinkStore(): LinkStore {
  const nonces = new Map<string, NonceRow>();
  const users = new Map<number, { wallet: string; linkedAt: Date }>();
  return {
    async insertNonce(nonce, telegramUserId, expiresAt) {
      if (nonces.has(nonce)) throw new Error("duplicate nonce");
      nonces.set(nonce, { telegramUserId, expiresAt, usedAt: null });
    },
    async getNonce(nonce) {
      const row = nonces.get(nonce);
      return row ? { ...row } : null;
    },
    async consumeNonce(nonce, now) {
      const row = nonces.get(nonce);
      if (!row || row.usedAt || row.expiresAt <= now) return false;
      row.usedAt = now;
      return true;
    },
    async findUserByWallet(wallet) {
      for (const [id, u] of users) if (u.wallet === wallet) return id;
      return null;
    },
    async saveLink(telegramUserId, wallet, linkedAt) {
      for (const [id, u] of users) if (u.wallet === wallet && id !== telegramUserId) throw new WalletTakenError();
      users.set(telegramUserId, { wallet, linkedAt });
    },
    async getWallet(telegramUserId) {
      return users.get(telegramUserId)?.wallet ?? null;
    },
  };
}

export function createSupabaseLinkStore(db: SupabaseClient): LinkStore {
  const fail = (what: string, message: string): never => {
    throw new Error(`${what} failed: ${message}`);
  };
  return {
    async insertNonce(nonce, telegramUserId, expiresAt) {
      const { error } = await db
        .from("link_nonces")
        .insert({ nonce, telegram_user_id: telegramUserId, expires_at: expiresAt.toISOString() });
      if (error) fail("link_nonces insert", error.message);
    },
    async getNonce(nonce) {
      const { data, error } = await db
        .from("link_nonces")
        .select("telegram_user_id, expires_at, used_at")
        .eq("nonce", nonce)
        .maybeSingle();
      if (error) fail("link_nonces read", error.message);
      if (!data) return null;
      return {
        telegramUserId: Number(data.telegram_user_id),
        expiresAt: new Date(data.expires_at as string),
        usedAt: data.used_at ? new Date(data.used_at as string) : null,
      };
    },
    async consumeNonce(nonce, now) {
      // One conditional UPDATE, so two simultaneous requests can't both use the nonce.
      const { data, error } = await db
        .from("link_nonces")
        .update({ used_at: now.toISOString() })
        .eq("nonce", nonce)
        .is("used_at", null)
        .gt("expires_at", now.toISOString())
        .select("nonce");
      if (error) fail("link_nonces update", error.message);
      return (data?.length ?? 0) === 1;
    },
    async findUserByWallet(wallet) {
      const { data, error } = await db.from("users").select("telegram_user_id").eq("wallet", wallet).maybeSingle();
      if (error) fail("users read", error.message);
      return data ? Number(data.telegram_user_id) : null;
    },
    async saveLink(telegramUserId, wallet, linkedAt) {
      // Upsert only these columns, so a stored telegram_username is kept.
      const { error } = await db
        .from("users")
        .upsert({ telegram_user_id: telegramUserId, wallet, linked_at: linkedAt.toISOString() });
      if (error?.code === "23505") throw new WalletTakenError();
      if (error) fail("users upsert", error.message);
    },
    async getWallet(telegramUserId) {
      const { data, error } = await db
        .from("users")
        .select("wallet")
        .eq("telegram_user_id", telegramUserId)
        .maybeSingle();
      if (error) fail("users read", error.message);
      return (data?.wallet as string | null | undefined) ?? null;
    },
  };
}

let defaultStore: LinkStore | undefined;

function getDefaultStore(): LinkStore {
  if (!defaultStore) {
    const db = getSupabase();
    // No memory fallback: on serverless, a nonce made by one instance must be readable by another.
    if (!db) throw new Error("Wallet linking needs Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    defaultStore = createSupabaseLinkStore(db);
  }
  return defaultStore;
}

export interface LinkOptions {
  store?: LinkStore;
  now?: () => Date;
}

// ---------- API ----------

const TelegramUserId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** 16 random bytes, base58: ~22 URL-safe characters. */
const NonceSchema = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{16,32}$/);

/** Create a single-use nonce for this Telegram user, valid for 10 minutes. */
export async function createLinkNonce(
  telegramUserId: number,
  opts: LinkOptions = {},
): Promise<{ nonce: string; expiresAt: Date }> {
  TelegramUserId.parse(telegramUserId);
  const store = opts.store ?? getDefaultStore();
  const now = opts.now?.() ?? new Date();
  const nonce = bs58.encode(randomBytes(16));
  const expiresAt = new Date(now.getTime() + LINK_NONCE_TTL_MS);
  await store.insertNonce(nonce, telegramUserId, expiresAt);
  return { nonce, expiresAt };
}

/** The exact text the wallet signs. Contains only the nonce: no names, ids or other personal data. */
export function linkMessage(nonce: string): string {
  return `Kolopot: link this wallet to Telegram. Nonce: ${nonce}`;
}

export type LinkFailure =
  | "invalid_input"
  | "unknown_nonce"
  | "expired"
  | "already_used"
  | "bad_signature"
  | "wallet_taken";

export type LinkResult =
  | { ok: true; telegramUserId: number; wallet: string }
  | { ok: false; reason: LinkFailure; message: string };

const MESSAGES: Record<LinkFailure, string> = {
  invalid_input: "Something was missing from the request. Please open the link from Telegram again.",
  unknown_nonce: "This link isn't valid. Ask the bot for a new one.",
  expired: "This link has expired (links last 10 minutes). Ask the bot for a new one.",
  already_used: "This link has already been used. Ask the bot for a new one.",
  bad_signature: "We couldn't confirm the signature from your wallet. Please try again.",
  wallet_taken: "This wallet is already linked to another Telegram account.",
};

const failure = (reason: LinkFailure): LinkResult => ({ ok: false, reason, message: MESSAGES[reason] });

const VerifyInput = z.object({
  nonce: NonceSchema,
  wallet: z.string().refine((v) => {
    try {
      return new PublicKey(v).toBase58() === v;
    } catch {
      return false;
    }
  }),
  /** base58-encoded 64-byte ed25519 signature, as returned by wallet signMessage + bs58.encode. */
  signature: z.string().min(1).max(100),
});

function signatureIsValid(message: string, wallet: string, signatureB58: string): boolean {
  let signature: Uint8Array;
  try {
    signature = bs58.decode(signatureB58);
  } catch {
    return false;
  }
  if (signature.length !== nacl.sign.signatureLength) return false;
  return nacl.sign.detached.verify(new TextEncoder().encode(message), signature, new PublicKey(wallet).toBytes());
}

/**
 * Check the wallet's signature over linkMessage(nonce), use up the nonce, and store the
 * Telegram user ↔ wallet link. Never throws for user mistakes: returns { ok: false, message }
 * with a plain-English message. Throws only on storage/infrastructure errors.
 */
export async function verifyAndLink(
  input: { nonce: string; wallet: string; signature: string },
  opts: LinkOptions = {},
): Promise<LinkResult> {
  const parsed = VerifyInput.safeParse(input);
  if (!parsed.success) return failure("invalid_input");
  const { nonce, wallet, signature } = parsed.data;
  const store = opts.store ?? getDefaultStore();
  const now = opts.now?.() ?? new Date();

  const row = await store.getNonce(nonce);
  if (!row) return failure("unknown_nonce");
  if (row.usedAt) return failure("already_used");
  if (row.expiresAt <= now) return failure("expired");

  // Check the signature before using up the nonce, so a bad attempt doesn't burn the link.
  if (!signatureIsValid(linkMessage(nonce), wallet, signature)) return failure("bad_signature");

  const owner = await store.findUserByWallet(wallet);
  if (owner !== null && owner !== row.telegramUserId) return failure("wallet_taken");

  if (!(await store.consumeNonce(nonce, now))) return failure("already_used");

  try {
    await store.saveLink(row.telegramUserId, wallet, now);
  } catch (e) {
    if (e instanceof WalletTakenError) return failure("wallet_taken");
    throw e;
  }
  return { ok: true, telegramUserId: row.telegramUserId, wallet };
}

/** The wallet linked to this Telegram user, or null. */
export async function getLinkedWallet(telegramUserId: number, opts: Pick<LinkOptions, "store"> = {}): Promise<string | null> {
  return (opts.store ?? getDefaultStore()).getWallet(TelegramUserId.parse(telegramUserId));
}

/** True if some chat user has linked this wallet. */
export async function isWalletLinked(wallet: string, opts: Pick<LinkOptions, "store"> = {}): Promise<boolean> {
  return (await (opts.store ?? getDefaultStore()).findUserByWallet(wallet)) !== null;
}
