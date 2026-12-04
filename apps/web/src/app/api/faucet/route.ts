// Devnet test-USDC faucet. All safety checks (devnet only, linked wallet, once per 24 h per
// wallet, our own test mint only) live in @kolopot/core's requestTestUsdc.
import { explorerTxUrl, isFaucetConfigured, requestTestUsdc } from "@kolopot/core";
import { z } from "zod";
import { Base58Key, fail, json, readBody, serverError } from "@/lib/server/http";
import { log } from "@/lib/server/telegram";

export async function GET(): Promise<Response> {
  return json({ ok: true, enabled: isFaucetConfigured() });
}

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, z.object({ wallet: Base58Key }));
  if (!body) return fail(400, "That doesn't look like a Solana wallet address.");
  try {
    const r = await requestTestUsdc(body.wallet, { log });
    if (!r.ok) {
      const when = r.nextClaimAt
        ? ` You can get more after ${r.nextClaimAt.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })} (Lagos time).`
        : "";
      return fail(r.reason === "cooldown" ? 429 : 400, r.message + when, { reason: r.reason });
    }
    return json({ ok: true, signature: r.signature, explorerUrl: explorerTxUrl(r.signature), solTopUp: r.solTopUpLamports > 0 });
  } catch (e) {
    return serverError("POST /api/faucet", e);
  }
}
