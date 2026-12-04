// Solana Pay transaction request (https://docs.solanapay.com/spec#specification-transaction-request).
//   GET  → { label, icon } shown by the wallet before paying.
//   POST { account } (+ ?reference=<pubkey>) → { transaction, message }: the unsigned
//        contribute transaction for that wallet. The reference key lets the pay page find
//        the payment on-chain afterwards and announce it.
// Wallets call this from their own origin, so it answers CORS preflights.
import { getChatForCircle } from "@kolopot/core";
import { z } from "zod";
import { Base58Key, json, readBody } from "@/lib/server/http";
import { log } from "@/lib/server/telegram";
import { buildContribute, parseKey, TxRefused } from "@/lib/server/tx";
import { webUrl } from "@/lib/server/web-url";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "access-control-allow-headers": "content-type, accept, accept-encoding",
};

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS });
}

export async function GET(_req: Request, ctx: RouteContext<"/api/pay/[circle]">): Promise<Response> {
  await ctx.params;
  return json({ label: "Kolopot", icon: `${webUrl()}/kolopot-icon.svg` }, { headers: CORS });
}

export async function POST(req: Request, ctx: RouteContext<"/api/pay/[circle]">): Promise<Response> {
  const { circle } = await ctx.params;
  const body = await readBody(req, z.object({ account: Base58Key }));
  if (!body) return json({ message: "Missing wallet address." }, { status: 400, headers: CORS });
  try {
    const ref = new URL(req.url).searchParams.get("reference");
    const tx = await buildContribute(
      parseKey(body.account, "wallet address"),
      parseKey(circle, "circle address"),
      ref ? parseKey(ref, "reference") : undefined,
    );
    const name = (await getChatForCircle(circle).catch(() => null))?.name;
    return json({ transaction: tx.transaction, message: `Your share for ${name ?? "your Kolopot circle"}` }, { headers: CORS });
  } catch (e) {
    if (e instanceof TxRefused) return json({ message: e.message }, { status: 400, headers: CORS });
    log(`POST /api/pay: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    return json({ message: "Something went wrong. Please try again." }, { status: 500, headers: CORS });
  }
}
