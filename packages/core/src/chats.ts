// Chat <-> circle mapping and wallet -> display name lookups.
//
// Supabase only stores *which* circle belongs to which group chat and the chat username of
// linked users. Everything about money (members, who paid, pot) is still read from the chain.
//
// Chat-agnostic: ids are plain numbers. The columns are named telegram_* because Telegram is
// the only adapter today; another adapter would add its own columns or table.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { getSupabase } from "./cache";
import { getConnection, getProgram, toCircleView, type CircleView } from "./circles";

export interface ChatCircle {
  circle: string;
  chatId: number;
  name: string | null;
  createdBy: number | null;
  createdAt: Date;
}

export interface ChatStore {
  /** Insert or replace the mapping for this circle. */
  attach(row: Omit<ChatCircle, "createdAt">, now: Date): Promise<void>;
  /** Remove the mapping for this circle (the circle itself stays on-chain). */
  detach(circle: string): Promise<void>;
  /** Most recently attached circle for the chat, or null. */
  latestForChat(chatId: number): Promise<ChatCircle | null>;
  /** The mapping row for this circle, or null. */
  byCircle(circle: string): Promise<ChatCircle | null>;
  /** All circles we know about (newest first, capped). */
  listAll(limit: number): Promise<ChatCircle[]>;
  /** wallet -> username (without "@") for linked users that have one. */
  usernamesForWallets(wallets: string[]): Promise<Map<string, string>>;
  /** Update the stored username of an already-linked user. Never creates a row. */
  updateUsername(userId: number, username: string | null): Promise<void>;
}

export function createMemoryChatStore(
  seed: { users?: Array<{ userId: number; wallet: string; username: string | null }> } = {},
): ChatStore {
  const circles = new Map<string, ChatCircle>();
  const users = new Map<number, { wallet: string; username: string | null }>();
  for (const u of seed.users ?? []) users.set(u.userId, { wallet: u.wallet, username: u.username });
  const newestFirst = (a: ChatCircle, b: ChatCircle) => b.createdAt.getTime() - a.createdAt.getTime();
  return {
    async attach(row, now) {
      circles.set(row.circle, { ...row, createdAt: now });
    },
    async detach(circle) {
      circles.delete(circle);
    },
    async latestForChat(chatId) {
      return [...circles.values()].filter((c) => c.chatId === chatId).sort(newestFirst)[0] ?? null;
    },
    async byCircle(circle) {
      return circles.get(circle) ?? null;
    },
    async listAll(limit) {
      return [...circles.values()].sort(newestFirst).slice(0, limit);
    },
    async usernamesForWallets(wallets) {
      const out = new Map<string, string>();
      for (const u of users.values()) if (u.username && wallets.includes(u.wallet)) out.set(u.wallet, u.username);
      return out;
    },
    async updateUsername(userId, username) {
      const u = users.get(userId);
      if (u) u.username = username;
    },
  };
}

const CircleRow = z.object({
  circle_pubkey: z.string(),
  telegram_chat_id: z.coerce.number(),
  name: z.string().nullable(),
  created_by: z.coerce.number().nullable(),
  created_at: z.string(),
});

const toChatCircle = (r: z.infer<typeof CircleRow>): ChatCircle => ({
  circle: r.circle_pubkey,
  chatId: r.telegram_chat_id,
  name: r.name,
  createdBy: r.created_by,
  createdAt: new Date(r.created_at),
});

export function createSupabaseChatStore(db: SupabaseClient): ChatStore {
  const fail = (what: string, message: string): never => {
    throw new Error(`${what} failed: ${message}`);
  };
  const cols = "circle_pubkey, telegram_chat_id, name, created_by, created_at";
  return {
    async attach(row, now) {
      const { error } = await db.from("circles").upsert({
        circle_pubkey: row.circle,
        telegram_chat_id: row.chatId,
        name: row.name,
        created_by: row.createdBy,
        created_at: now.toISOString(),
      });
      if (error) fail("circles upsert", error.message);
    },
    async detach(circle) {
      const { error } = await db.from("circles").delete().eq("circle_pubkey", circle);
      if (error) fail("circles delete", error.message);
    },
    async latestForChat(chatId) {
      const { data, error } = await db
        .from("circles")
        .select(cols)
        .eq("telegram_chat_id", chatId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) fail("circles read", error.message);
      return data ? toChatCircle(CircleRow.parse(data)) : null;
    },
    async byCircle(circle) {
      const { data, error } = await db.from("circles").select(cols).eq("circle_pubkey", circle).maybeSingle();
      if (error) fail("circles read", error.message);
      return data ? toChatCircle(CircleRow.parse(data)) : null;
    },
    async listAll(limit) {
      const { data, error } = await db
        .from("circles")
        .select(cols)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) fail("circles read", error.message);
      return (data ?? []).map((r) => toChatCircle(CircleRow.parse(r)));
    },
    async usernamesForWallets(wallets) {
      const out = new Map<string, string>();
      if (wallets.length === 0) return out;
      const { data, error } = await db
        .from("users")
        .select("wallet, telegram_username")
        .in("wallet", wallets);
      if (error) fail("users read", error.message);
      for (const r of data ?? []) {
        if (typeof r.wallet === "string" && typeof r.telegram_username === "string" && r.telegram_username) {
          out.set(r.wallet, r.telegram_username);
        }
      }
      return out;
    },
    async updateUsername(userId, username) {
      const { error } = await db
        .from("users")
        .update({ telegram_username: username })
        .eq("telegram_user_id", userId);
      if (error) fail("users update", error.message);
    },
  };
}

let defaultStore: ChatStore | undefined;

function getDefaultStore(): ChatStore {
  if (!defaultStore) {
    const db = getSupabase();
    if (!db) throw new Error("Chat ↔ circle mapping needs Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    defaultStore = createSupabaseChatStore(db);
  }
  return defaultStore;
}

export interface ChatOptions {
  store?: ChatStore;
  now?: () => Date;
}

const ChatId = z.number().int().refine((n) => n !== 0 && Number.isSafeInteger(n));
const UserId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const CircleAddress = z.string().refine((v) => {
  try {
    return new PublicKey(v).toBase58() === v;
  } catch {
    return false;
  }
});

/**
 * Record that `circle` belongs to group chat `chatId`. The caller must have checked the
 * circle on-chain first (it exists, and the person attaching it is allowed to).
 */
export async function attachCircleToChat(
  input: { circle: string; chatId: number; name: string | null; createdBy: number | null },
  opts: ChatOptions = {},
): Promise<void> {
  const row = {
    circle: CircleAddress.parse(input.circle),
    chatId: ChatId.parse(input.chatId),
    name: input.name ? input.name.slice(0, 64) : null,
    createdBy: input.createdBy === null ? null : UserId.parse(input.createdBy),
  };
  await (opts.store ?? getDefaultStore()).attach(row, opts.now?.() ?? new Date());
}

/**
 * Detach the group chat's current circle (the most recently attached one). Returns what was
 * detached, or null if the chat had none. The circle and its money stay on-chain untouched;
 * the chat simply stops using it (and falls back to an older attached circle, if any).
 */
export async function detachChatCircle(chatId: number, opts: ChatOptions = {}): Promise<ChatCircle | null> {
  const store = opts.store ?? getDefaultStore();
  const row = await store.latestForChat(ChatId.parse(chatId));
  if (row) await store.detach(row.circle);
  return row;
}

/** The circle this group chat uses (the most recently attached one), or null. */
export async function getCircleForChat(chatId: number, opts: ChatOptions = {}): Promise<ChatCircle | null> {
  return (opts.store ?? getDefaultStore()).latestForChat(ChatId.parse(chatId));
}

/** The chat a circle belongs to, or null if it isn't attached to one. */
export async function getChatForCircle(circle: string, opts: ChatOptions = {}): Promise<ChatCircle | null> {
  return (opts.store ?? getDefaultStore()).byCircle(CircleAddress.parse(circle));
}

/** wallet -> chat username (no "@") for linked users who have a username. */
export async function getUsernamesForWallets(
  wallets: string[],
  opts: ChatOptions = {},
): Promise<Map<string, string>> {
  return (opts.store ?? getDefaultStore()).usernamesForWallets(wallets);
}

/** Keep a linked user's username up to date. Does nothing for users who haven't linked. */
export async function rememberUsername(
  userId: number,
  username: string | null,
  opts: ChatOptions = {},
): Promise<void> {
  await (opts.store ?? getDefaultStore()).updateUsername(UserId.parse(userId), username);
}

export interface MemberCircle {
  chat: ChatCircle;
  circle: CircleView;
}

/**
 * Circles we track that this wallet is a member of, read from the chain in one batch.
 * Only circles attached to a chat are searched (newest 100).
 */
export async function findCirclesForWallet(wallet: string, opts: ChatOptions = {}): Promise<MemberCircle[]> {
  const rows = await (opts.store ?? getDefaultStore()).listAll(100);
  if (rows.length === 0) return [];
  const program = getProgram(getConnection());
  const raws = await program.account.circle.fetchMultiple(rows.map((r) => new PublicKey(r.circle)));
  const out: MemberCircle[] = [];
  rows.forEach((chat, i) => {
    const raw = raws[i];
    if (!raw || !raw.members.some((m) => m.toBase58() === wallet)) return;
    const address = new PublicKey(chat.circle);
    // Vault balance isn't needed for "which circles am I in"; skip the extra RPC calls.
    out.push({ chat, circle: toCircleView(address, raw, null) });
  });
  return out;
}
