// A circle's current state, read from the chain, plus member names and the ₦ rate.
import { circlePayload } from "@/lib/server/circle-payload";
import { fail, json, serverError } from "@/lib/server/http";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { viewerFromCookieHeader } from "@/lib/server/viewer";

export async function GET(req: Request, ctx: RouteContext<"/api/circles/[circle]">): Promise<Response> {
  const { circle } = await ctx.params;
  try {
    parseKey(circle, "circle address");
    // Private circles: names and wallets only for a member who has proven their wallet.
    const payload = await circlePayload(circle, viewerFromCookieHeader(circle, req.headers.get("cookie")));
    if (!payload) return fail(404, "We couldn't find this circle.");
    return json({ ok: true, ...payload });
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message);
    return serverError("GET /api/circles/[circle]", e);
  }
}
