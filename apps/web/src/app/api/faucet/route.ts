// Devnet test-USDC faucet. All safety checks (devnet only, once per 24 h per wallet, our own
// test mint only) live in @kolopot/core. Telegram-linked wallets claim as before; other wallets
// (website-only users) sign a short message to prove the wallet is theirs, and each IP gets a
// few claims per 24 h (stored only as a salted hash).
import { explorerTxUrl, faucetProofMessage, isCngnConfigured, isFaucetConfigured, requestTestUsdcWeb } from "@kolopot/core";
import { z } from "zod";
import { Base58Key, fail, json, readBody, serverError } from "@/lib/server/http";
import { log } from "@/lib/server/telegram";

export async function GET(): Promise<Response> {
  return json({ ok: true, enabled: isFaucetConfigured(), cngn: isFaucetConfigured() && isCngnConfigured() });
}

const Body = z.object({
  wallet: Base58Key,
  proof: z.object({ issuedAt: z.string().max(40), signature: z.string().max(200) }).optional(),
});

/** The caller's IP as Vercel reports it (first x-forwarded-for entry). */
function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "That doesn't look like a Solana wallet address.");
  try {
    const r = await requestTestUsdcWeb({ wallet: body.wallet, ip: clientIp(req), proof: body.proof }, { log });
    if (!r.ok) {
      if (r.reason === "needs_proof") {
        // The browser signs this exact text and asks again.
        const issuedAt = new Date().toISOString();
        return fail(401, r.message, { reason: r.reason, issuedAt, proofMessage: faucetProofMessage(body.wallet, issuedAt) });
      }
      const when =
        "nextClaimAt" in r && r.nextClaimAt
          ? ` You can get more after ${r.nextClaimAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })} (Lagos time).`
          : "";
      const status = r.reason === "cooldown" || r.reason === "ip_cooldown" ? 429 : 400;
      return fail(status, r.message + when, { reason: r.reason });
    }
    return json({
      ok: true,
      signature: r.signature,
      explorerUrl: explorerTxUrl(r.signature),
      solTopUp: r.solTopUpLamports > 0,
      cngnSent: r.cngnAmount > 0n,
    });
  } catch (e) {
    return serverError("POST /api/faucet", e);
  }
}
