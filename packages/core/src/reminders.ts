// Payment reminders. Chat-agnostic: this decides which circles are due and records that a
// reminder went out; the caller passes in how to actually send one (the Telegram notifier
// today). Money state comes from the chain; Supabase only stores last_reminded_at.
import type { SupabaseClient } from "@supabase/supabase-js";
import { PublicKey } from "@solana/web3.js";
import { getSupabase } from "./cache";
import { getConnection, getProgram, toCircleView, type CircleView } from "./circles";

export type ReminderSkip =
  | "not_active"
  | "everyone_paid"
  | "too_early"
  | "already_reminded_today"
  | "not_on_chain";

export type ReminderOutcome =
  | { circle: string; result: "reminded"; waitingOn: number }
  | { circle: string; result: "skipped"; reason: ReminderSkip }
  | { circle: string; result: "failed"; message: string };

/** Midnight in Lagos (WAT, UTC+1, no daylight saving) at or before `now`. */
export function startOfLagosDay(now: Date): Date {
  const shifted = new Date(now.getTime() + 60 * 60 * 1000);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - 60 * 60 * 1000);
}

/**
 * Should this circle get a reminder now? Active, someone hasn't paid, the round has been open
 * longer than half its period (unless `ignoreAge`, for a manual test), and no reminder yet
 * today (Lagos time).
 */
export function reminderDue(
  circle: CircleView,
  lastRemindedAt: Date | null,
  now: Date,
  opts: { ignoreAge?: boolean } = {},
): { due: true } | { due: false; reason: ReminderSkip } {
  if (circle.status !== "active" || !circle.roundStartedAt) return { due: false, reason: "not_active" };
  if (circle.waitingOn.length === 0) return { due: false, reason: "everyone_paid" };
  const openMs = now.getTime() - circle.roundStartedAt.getTime();
  if (!opts.ignoreAge && openMs <= (circle.periodSeconds * 1000) / 2) return { due: false, reason: "too_early" };
  if (lastRemindedAt && lastRemindedAt.getTime() >= startOfLagosDay(now).getTime()) {
    return { due: false, reason: "already_reminded_today" };
  }
  return { due: true };
}

export interface ReminderRow {
  circle: string;
  lastRemindedAt: Date | null;
}

export interface ReminderStore {
  /** Circles attached to a chat, newest first. */
  list(limit: number): Promise<ReminderRow[]>;
  /**
   * Atomically set last_reminded_at = now if it's still before `notBefore` (or empty).
   * Returns false if another run got there first.
   */
  claim(circle: string, now: Date, notBefore: Date): Promise<boolean>;
  /** Put the previous value back (sending failed, so a later run can try again). */
  restore(circle: string, previous: Date | null): Promise<void>;
}

export function createSupabaseReminderStore(db: SupabaseClient): ReminderStore {
  const fail = (what: string, message: string): never => {
    throw new Error(`${what} failed: ${message}${/last_reminded_at/.test(message) ? " (apply supabase/migrations/0003_reminders.sql)" : ""}`);
  };
  return {
    async list(limit) {
      const { data, error } = await db
        .from("circles")
        .select("circle_pubkey, last_reminded_at")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) fail("circles read", error.message);
      return (data ?? []).map((r) => ({
        circle: String(r.circle_pubkey),
        lastRemindedAt: r.last_reminded_at ? new Date(String(r.last_reminded_at)) : null,
      }));
    },
    async claim(circle, now, notBefore) {
      const { data, error } = await db
        .from("circles")
        .update({ last_reminded_at: now.toISOString() })
        .eq("circle_pubkey", circle)
        .or(`last_reminded_at.is.null,last_reminded_at.lt."${notBefore.toISOString()}"`)
        .select("circle_pubkey");
      if (error) fail("circles update", error.message);
      return (data ?? []).length > 0;
    },
    async restore(circle, previous) {
      const { error } = await db
        .from("circles")
        .update({ last_reminded_at: previous?.toISOString() ?? null })
        .eq("circle_pubkey", circle);
      if (error) fail("circles update", error.message);
    },
  };
}

export interface RunRemindersOptions {
  /** Send the reminder for this circle (e.g. post in its group chat). */
  send: (circle: string) => Promise<void>;
  now?: Date;
  /** Manual test: only this circle, and skip the half-period rule (the once-a-day rule still applies). */
  testCircle?: string;
  store?: ReminderStore;
  /** Reads the circles; defaults to one batched read from the chain. */
  loadCircles?: (addresses: string[]) => Promise<Array<CircleView | null>>;
}

async function loadFromChain(addresses: string[]): Promise<Array<CircleView | null>> {
  const keys = addresses.map((a) => new PublicKey(a));
  const raws = await getProgram(getConnection()).account.circle.fetchMultiple(keys);
  // Vault balances aren't needed to decide on reminders.
  return raws.map((raw, i) => (raw ? toCircleView(keys[i]!, raw, null) : null));
}

/** Check every attached circle and send the reminders that are due. One failure doesn't stop the rest. */
export async function runReminders(opts: RunRemindersOptions): Promise<ReminderOutcome[]> {
  const store = opts.store ?? defaultStore();
  const now = opts.now ?? new Date();
  let rows = await store.list(500);
  if (opts.testCircle) rows = rows.filter((r) => r.circle === opts.testCircle);
  if (rows.length === 0) return [];
  const circles = await (opts.loadCircles ?? loadFromChain)(rows.map((r) => r.circle));
  const notBefore = startOfLagosDay(now);

  const out: ReminderOutcome[] = [];
  for (const [i, row] of rows.entries()) {
    const circle = circles[i];
    if (!circle) {
      out.push({ circle: row.circle, result: "skipped", reason: "not_on_chain" });
      continue;
    }
    const due = reminderDue(circle, row.lastRemindedAt, now, { ignoreAge: Boolean(opts.testCircle) });
    if (!due.due) {
      out.push({ circle: row.circle, result: "skipped", reason: due.reason });
      continue;
    }
    const previous = row.lastRemindedAt;
    if (!(await store.claim(row.circle, now, notBefore))) {
      out.push({ circle: row.circle, result: "skipped", reason: "already_reminded_today" });
      continue;
    }
    try {
      await opts.send(row.circle);
      out.push({ circle: row.circle, result: "reminded", waitingOn: circle.waitingOn.length });
    } catch (e) {
      await store.restore(row.circle, previous).catch(() => {});
      out.push({ circle: row.circle, result: "failed", message: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}

let defaultReminderStore: ReminderStore | undefined;
function defaultStore(): ReminderStore {
  if (!defaultReminderStore) {
    const db = getSupabase();
    if (!db) throw new Error("Reminders need Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    defaultReminderStore = createSupabaseReminderStore(db);
  }
  return defaultReminderStore;
}
