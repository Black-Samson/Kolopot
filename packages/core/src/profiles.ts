// Circle profiles: labels and settings for circles created on the website (name, optional
// savings goal, private flag). Chat-agnostic. Money state is never stored here: members, who
// paid and the pot always come from the chain.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PublicKey } from "@solana/web3.js";
import { z } from "zod";
import { getSupabase } from "./cache";
import { getConnection, getProgram, toCircleView, type CircleView } from "./circles";
import type { ChatStore } from "./chats";
import { createSupabaseChatStore } from "./chats";

export const GOAL_CATEGORIES = ["rent", "school_fees", "business", "wedding", "other"] as const;
export type GoalCategory = (typeof GOAL_CATEGORIES)[number];

export const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  rent: "Rent",
  school_fees: "School fees",
  business: "Business",
  wedding: "Wedding",
  other: "Other",
};

export interface CircleGoal {
  label: string | null;
  category: GoalCategory | null;
  /** YYYY-MM-DD */
  targetDate: string | null;
}

export interface CircleProfile {
  circle: string;
  adminWallet: string;
  name: string;
  goal: CircleGoal | null;
  isPrivate: boolean;
  createdVia: "web" | "telegram";
  createdAt: Date;
}

const Base58Key = z.string().refine((v) => {
  try {
    return new PublicKey(v).toBase58() === v;
  } catch {
    return false;
  }
}, "must be a base58 Solana address");

const IsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v), "not a real date");

/** What the create form may send for the goal. Every field optional; empty strings = not set. */
export const GoalInput = z.object({
  label: z.string().trim().max(80).optional(),
  category: z.enum(GOAL_CATEGORIES).optional(),
  targetDate: IsoDate.optional(),
});
export type GoalInput = z.infer<typeof GoalInput>;

/** Normalise a goal: null when nothing was filled in. */
export function normaliseGoal(input: GoalInput | undefined): CircleGoal | null {
  if (!input) return null;
  const goal: CircleGoal = {
    label: input.label?.trim() ? input.label.trim() : null,
    category: input.category ?? null,
    targetDate: input.targetDate ?? null,
  };
  return goal.label || goal.category || goal.targetDate ? goal : null;
}

export interface ProfileStore {
  /** Insert only: returns false if the circle already has a profile (first write wins). */
  insert(p: Omit<CircleProfile, "createdAt">, now: Date): Promise<boolean>;
  get(circle: string): Promise<CircleProfile | null>;
  /** Newest first, capped. */
  listRecent(limit: number): Promise<CircleProfile[]>;
}

export function createMemoryProfileStore(): ProfileStore {
  const rows = new Map<string, CircleProfile>();
  return {
    async insert(p, now) {
      if (rows.has(p.circle)) return false;
      rows.set(p.circle, { ...p, createdAt: now });
      return true;
    },
    async get(circle) {
      return rows.get(circle) ?? null;
    },
    async listRecent(limit) {
      return [...rows.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
    },
  };
}

const Row = z.object({
  circle_pubkey: z.string(),
  admin_wallet: z.string(),
  name: z.string(),
  goal_label: z.string().nullable(),
  goal_category: z.enum(GOAL_CATEGORIES).nullable(),
  goal_target_date: z.string().nullable(),
  is_private: z.boolean(),
  created_via: z.enum(["web", "telegram"]),
  created_at: z.string(),
});
const COLS = "circle_pubkey, admin_wallet, name, goal_label, goal_category, goal_target_date, is_private, created_via, created_at";

function fromRow(r: z.infer<typeof Row>): CircleProfile {
  const goal: CircleGoal = { label: r.goal_label, category: r.goal_category, targetDate: r.goal_target_date };
  return {
    circle: r.circle_pubkey,
    adminWallet: r.admin_wallet,
    name: r.name,
    goal: goal.label || goal.category || goal.targetDate ? goal : null,
    isPrivate: r.is_private,
    createdVia: r.created_via,
    createdAt: new Date(r.created_at),
  };
}

export function createSupabaseProfileStore(db: SupabaseClient): ProfileStore {
  return {
    async insert(p, now) {
      const { error } = await db.from("circle_profiles").insert({
        circle_pubkey: p.circle,
        admin_wallet: p.adminWallet,
        name: p.name,
        goal_label: p.goal?.label ?? null,
        goal_category: p.goal?.category ?? null,
        goal_target_date: p.goal?.targetDate ?? null,
        is_private: p.isPrivate,
        created_via: p.createdVia,
        created_at: now.toISOString(),
      });
      if (error?.code === "23505") return false; // unique violation: already has a profile
      if (error) throw new Error(`circle_profiles insert failed: ${error.message}`);
      return true;
    },
    async get(circle) {
      const { data, error } = await db.from("circle_profiles").select(COLS).eq("circle_pubkey", circle).maybeSingle();
      if (error) throw new Error(`circle_profiles read failed: ${error.message}`);
      return data ? fromRow(Row.parse(data)) : null;
    },
    async listRecent(limit) {
      const { data, error } = await db
        .from("circle_profiles")
        .select(COLS)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw new Error(`circle_profiles read failed: ${error.message}`);
      return (data ?? []).map((r) => fromRow(Row.parse(r)));
    },
  };
}

let defaultStore: ProfileStore | undefined;
function getDefaultStore(): ProfileStore {
  if (!defaultStore) {
    const db = getSupabase();
    if (!db) throw new Error("Circle profiles need Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    defaultStore = createSupabaseProfileStore(db);
  }
  return defaultStore;
}

export interface ProfileOptions {
  store?: ProfileStore;
  now?: () => Date;
}

const Name = z.string().trim().min(1).max(64);

/**
 * Save a web circle's profile. The caller must already have checked on-chain that the circle
 * exists and that `adminWallet` is its admin. First write wins: returns false if it exists.
 */
export async function saveCircleProfile(
  input: { circle: string; adminWallet: string; name: string; goal: CircleGoal | null; isPrivate: boolean; createdVia?: "web" | "telegram" },
  opts: ProfileOptions = {},
): Promise<boolean> {
  return (opts.store ?? getDefaultStore()).insert(
    {
      circle: Base58Key.parse(input.circle),
      adminWallet: Base58Key.parse(input.adminWallet),
      name: Name.parse(input.name),
      goal: input.goal,
      isPrivate: input.isPrivate,
      createdVia: input.createdVia ?? "web",
    },
    opts.now?.() ?? new Date(),
  );
}

export async function getCircleProfile(circle: string, opts: ProfileOptions = {}): Promise<CircleProfile | null> {
  return (opts.store ?? getDefaultStore()).get(Base58Key.parse(circle));
}

export interface WalletCircle {
  circle: CircleView;
  name: string | null;
  role: { admin: boolean; member: boolean };
  /** Attached to a group chat? */
  hasChat: boolean;
}

/**
 * Circles this wallet created or joined, among the ones we know about (newest 200 web circles
 * + newest 100 chat circles). Membership and admin are read from the chain, never the database.
 */
export async function findCirclesForWalletAnyRole(
  wallet: string,
  opts: { profiles?: ProfileStore; chats?: ChatStore } = {},
): Promise<WalletCircle[]> {
  Base58Key.parse(wallet);
  const profiles = opts.profiles ?? getDefaultStore();
  const chats =
    opts.chats ??
    (() => {
      const db = getSupabase();
      if (!db) throw new Error("Needs Supabase.");
      return createSupabaseChatStore(db);
    })();
  const [webRows, chatRows] = await Promise.all([profiles.listRecent(200), chats.listAll(100)]);
  const names = new Map<string, string | null>();
  const withChat = new Set<string>();
  for (const r of webRows) names.set(r.circle, r.name);
  for (const r of chatRows) {
    withChat.add(r.circle);
    if (!names.get(r.circle)) names.set(r.circle, r.name);
  }
  const addresses = [...names.keys()];
  if (addresses.length === 0) return [];
  const program = getProgram(getConnection());
  const out: WalletCircle[] = [];
  // getMultipleAccounts takes at most 100 keys per call.
  for (let i = 0; i < addresses.length; i += 100) {
    const batch = addresses.slice(i, i + 100);
    const raws = await program.account.circle.fetchMultiple(batch.map((a) => new PublicKey(a)));
    batch.forEach((address, j) => {
      const raw = raws[j];
      if (!raw) return;
      const admin = raw.admin.toBase58() === wallet;
      const member = raw.members.some((m) => m.toBase58() === wallet);
      if (!admin && !member) return;
      out.push({
        circle: toCircleView(new PublicKey(address), raw, null),
        name: names.get(address) ?? null,
        role: { admin, member },
        hasChat: withChat.has(address),
      });
    });
  }
  return out;
}
