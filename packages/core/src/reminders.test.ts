import { describe, expect, it, vi } from "vitest";
import type { CircleView } from "./circles";
import { reminderDue, runReminders, startOfLagosDay, type ReminderRow, type ReminderStore } from "./reminders";

const WEEK = 7 * 86400;
const NOW = new Date("2026-12-10T12:00:00Z"); // 13:00 in Lagos

function circle(over: Partial<CircleView> = {}): CircleView {
  return {
    address: "C1",
    status: "active",
    waitingOn: ["W2"],
    periodSeconds: WEEK,
    roundStartedAt: new Date(NOW.getTime() - 4 * 86400_000), // 4 days into a 7-day round
    ...over,
  } as CircleView;
}

describe("startOfLagosDay", () => {
  it("is midnight WAT (23:00 UTC the day before)", () => {
    expect(startOfLagosDay(NOW).toISOString()).toBe("2026-12-09T23:00:00.000Z");
    expect(startOfLagosDay(new Date("2026-12-10T23:30:00Z")).toISOString()).toBe("2026-12-10T23:00:00.000Z");
  });
});

describe("reminderDue", () => {
  it("is due past half the period with someone unpaid and no reminder today", () => {
    expect(reminderDue(circle(), null, NOW)).toEqual({ due: true });
    expect(reminderDue(circle(), new Date("2026-12-09T22:59:00Z"), NOW)).toEqual({ due: true }); // yesterday in Lagos
  });

  it("skips early rounds, paid-up rounds, inactive circles and circles reminded today", () => {
    expect(reminderDue(circle({ roundStartedAt: new Date(NOW.getTime() - 3 * 86400_000) }), null, NOW)).toEqual({ due: false, reason: "too_early" });
    expect(reminderDue(circle({ waitingOn: [] }), null, NOW)).toEqual({ due: false, reason: "everyone_paid" });
    expect(reminderDue(circle({ status: "open", roundStartedAt: null }), null, NOW)).toEqual({ due: false, reason: "not_active" });
    expect(reminderDue(circle({ status: "completed" }), null, NOW)).toEqual({ due: false, reason: "not_active" });
    expect(reminderDue(circle(), new Date("2026-12-09T23:00:00Z"), NOW)).toEqual({ due: false, reason: "already_reminded_today" });
  });

  it("a manual test skips only the age rule", () => {
    const fresh = circle({ roundStartedAt: new Date(NOW.getTime() - 60_000) });
    expect(reminderDue(fresh, null, NOW, { ignoreAge: true })).toEqual({ due: true });
    expect(reminderDue(fresh, NOW, NOW, { ignoreAge: true })).toEqual({ due: false, reason: "already_reminded_today" });
  });
});

function memoryStore(rows: ReminderRow[]): ReminderStore & { rows: ReminderRow[] } {
  return {
    rows,
    async list() {
      return rows;
    },
    async claim(c, now, notBefore) {
      const r = rows.find((x) => x.circle === c)!;
      if (r.lastRemindedAt && r.lastRemindedAt >= notBefore) return false;
      r.lastRemindedAt = now;
      return true;
    },
    async restore(c, previous) {
      rows.find((x) => x.circle === c)!.lastRemindedAt = previous;
    },
  };
}

describe("runReminders", () => {
  it("reminds each due circle once per day, and records it", async () => {
    const store = memoryStore([
      { circle: "C1", lastRemindedAt: null },
      { circle: "C2", lastRemindedAt: null },
      { circle: "GONE", lastRemindedAt: null },
    ]);
    const send = vi.fn(async () => {});
    const loadCircles = async (a: string[]) => a.map((x) => (x === "C1" ? circle() : x === "C2" ? circle({ waitingOn: [] }) : null));
    const first = await runReminders({ send, now: NOW, store, loadCircles });
    expect(first).toEqual([
      { circle: "C1", result: "reminded", waitingOn: 1 },
      { circle: "C2", result: "skipped", reason: "everyone_paid" },
      { circle: "GONE", result: "skipped", reason: "not_on_chain" },
    ]);
    expect(send).toHaveBeenCalledWith("C1");
    expect(store.rows[0]!.lastRemindedAt).toEqual(NOW);

    const again = await runReminders({ send, now: new Date(NOW.getTime() + 6 * 3600_000), store, loadCircles });
    expect(again[0]).toEqual({ circle: "C1", result: "skipped", reason: "already_reminded_today" });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("puts last_reminded_at back if sending fails, so a later run retries", async () => {
    const before = new Date("2026-12-08T10:00:00Z");
    const store = memoryStore([{ circle: "C1", lastRemindedAt: before }]);
    const out = await runReminders({
      send: async () => {
        throw new Error("Telegram down");
      },
      now: NOW,
      store,
      loadCircles: async () => [circle()],
    });
    expect(out).toEqual([{ circle: "C1", result: "failed", message: "Telegram down" }]);
    expect(store.rows[0]!.lastRemindedAt).toEqual(before);
  });

  it("test mode only looks at the named circle and ignores the age rule", async () => {
    const store = memoryStore([
      { circle: "C1", lastRemindedAt: null },
      { circle: "C2", lastRemindedAt: null },
    ]);
    const send = vi.fn(async () => {});
    const out = await runReminders({
      send,
      now: NOW,
      store,
      testCircle: "C2",
      loadCircles: async () => [circle({ roundStartedAt: new Date(NOW.getTime() - 60_000) })],
    });
    expect(out).toEqual([{ circle: "C2", result: "reminded", waitingOn: 1 }]);
    expect(send).toHaveBeenCalledWith("C2");
  });
});
