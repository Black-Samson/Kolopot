// Private circles: a member signs a short message with their wallet; if that wallet is a member
// (or the organiser) ON-CHAIN, we set an httpOnly cookie so this browser sees names and wallets
// for 24 hours. A display setting only: the circle's accounts on Solana are public.
import { getCircle, isFreshIssuedAt, verifyWalletMessage } from "@kolopot/core";
import { z } from "zod";
import { Base58Key, fail, json, readBody, serverError } from "@/lib/server/http";
import { parseKey, TxRefused } from "@/lib/server/tx";
import { signViewer, VIEWER_TTL_SECONDS, viewerCookieName } from "@/lib/server/viewer";
import { unlockMessage } from "@/lib/unlock-message";

const Body = z.object({ wallet: Base58Key, issuedAt: z.string().max(40), signature: z.string().max(200) });

export async function POST(req: Request, ctx: RouteContext<"/api/circles/[circle]/unlock">): Promise<Response> {
  const { circle } = await ctx.params;
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request. Please try again.");
  try {
    parseKey(circle, "circle address");
    if (!isFreshIssuedAt(body.issuedAt, 5 * 60 * 1000) || !verifyWalletMessage(body.wallet, unlockMessage(circle, body.wallet, body.issuedAt), body.signature)) {
      return fail(400, "We couldn't check that signature. Please try again.");
    }
    const c = await getCircle(circle);
    if (!c) return fail(404, "We couldn't find this circle.");
    if (c.admin !== body.wallet && !c.members.some((m) => m.wallet === body.wallet)) {
      return fail(403, "This wallet isn't in this circle, so its details stay hidden.");
    }
    const res = json({ ok: true });
    const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
    res.headers.append(
      "set-cookie",
      `${viewerCookieName(circle)}=${encodeURIComponent(signViewer(circle, body.wallet))}; Path=/; Max-Age=${VIEWER_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure}`,
    );
    return res;
  } catch (e) {
    if (e instanceof TxRefused) return fail(400, e.message);
    return serverError("POST /api/circles/[circle]/unlock", e);
  }
}
