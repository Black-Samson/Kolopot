// Wallet linking. GET returns the exact text the wallet must sign for a nonce; POST checks
// the signature and links the wallet to the Telegram user the nonce was made for.
import { isFaucetConfigured, linkMessage, verifyAndLink } from "@kolopot/core";
import { messages as M } from "@kolopot/bot";
import { z } from "zod";
import { fail, json, readBody, serverError } from "@/lib/server/http";
import { dm } from "@/lib/server/telegram";

const Nonce = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{16,32}$/);

export async function GET(req: Request): Promise<Response> {
  const nonce = Nonce.safeParse(new URL(req.url).searchParams.get("nonce"));
  if (!nonce.success) return fail(400, "This link is incomplete. Please open it again from Telegram.");
  return json({ ok: true, message: linkMessage(nonce.data) });
}

const Body = z.object({ nonce: z.string(), wallet: z.string(), signature: z.string() });

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request. Please open the link from Telegram again.");
  try {
    const r = await verifyAndLink(body);
    if (!r.ok) return fail(400, r.message, { reason: r.reason });
    // Confirm in their private chat with the bot (best effort).
    await dm(r.telegramUserId, M.walletLinked({ wallet: r.wallet, faucet: isFaucetConfigured() }));
    return json({ ok: true, wallet: r.wallet });
  } catch (e) {
    return serverError("POST /api/link", e);
  }
}
