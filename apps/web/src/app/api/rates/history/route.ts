// ₦ per USDC history from CoinGecko for one chart window (3m, 1y, 3y, max), with the
// one-liner describing it. Used by the value card's window toggles.
import { isRateWindow } from "@kolopot/core";
import { fail, json, serverError } from "@/lib/server/http";
import { rateWindow } from "@/lib/server/value";

export async function GET(req: Request): Promise<Response> {
  const w = new URL(req.url).searchParams.get("window") ?? "1y";
  if (!isRateWindow(w)) return fail(400, "Pick 3m, 1y, 3y or max.");
  try {
    return json({ ok: true, ...(await rateWindow(w)) }, { headers: { "cache-control": "public, max-age=600" } });
  } catch (e) {
    return serverError("GET /api/rates/history", e);
  }
}
