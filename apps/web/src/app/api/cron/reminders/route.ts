// Payment reminders, called every 6 hours by GitHub Actions (.github/workflows/reminders.yml).
// Protected by CRON_SECRET: send "Authorization: Bearer <CRON_SECRET>".
// ?test_circle=<address> checks only that circle and skips the "half the period has passed"
// rule, so a reminder can be tried on demand. The once-per-day rule still applies.
import { timingSafeEqual } from "node:crypto";
import { runReminders } from "@kolopot/core";
import { fail, json, serverError } from "@/lib/server/http";
import { getNotifier, log } from "@/lib/server/telegram";
import { parseKey, TxRefused } from "@/lib/server/tx";

export const maxDuration = 60;

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice("Bearer ".length));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request): Promise<Response> {
  if (!authorized(req.headers.get("authorization"))) return fail(401, "Unauthorized");
  const testCircle = new URL(req.url).searchParams.get("test_circle") ?? undefined;
  try {
    if (testCircle) parseKey(testCircle, "test circle address");
    const notifier = getNotifier();
    const results = await runReminders({ send: (circle) => notifier.notifyReminder({ circle }), testCircle });
    for (const r of results) if (r.result === "failed") log(`reminder for ${r.circle} failed: ${r.message}`);
    return json({
      ok: true,
      checked: results.length,
      reminded: results.filter((r) => r.result === "reminded").length,
      failed: results.filter((r) => r.result === "failed").length,
      results: results.map((r) => (r.result === "failed" ? { circle: r.circle, result: r.result } : r)),
    });
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message);
    return serverError("GET /api/cron/reminders", e);
  }
}
