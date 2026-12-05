// Solana Pay transaction request (https://docs.solanapay.com/spec#specification-transaction-request).
//   GET  → { label, icon } shown by the wallet before paying.
//   POST { account } (+ ?reference=<pubkey>) → { transaction, message }: the unsigned
//        contribute transaction for that wallet, carrying a reference key (the page's, or a
//        fresh one). After answering, the server watches that key for ~3 min and announces
//        the payment in the group, so a QR scanned straight from Telegram works too.
// Wallets call this from their own origin, so it answers CORS preflights.
import { getChatForCircle } from "@kolopot/core";
import { Keypair } from "@solana/web3.js";
import { after } from "next/server";
import { z } from "zod";
import { Base58Key, json, readBody } from "@/lib/server/http";
import { log } from "@/lib/server/telegram";
import { watchReference } from "@/lib/server/pay-watch";
import { buildContribute, parseKey, TxRefused } from "@/lib/server/tx";
import { webUrl } from "@/lib/server/web-url";

// Room for the watcher that runs after the response (Next `after` runs within this limit).
// On Vercel this needs Fluid compute (apps/web/vercel.json): the Hobby plan then allows up to
// 300 s, and time spent waiting between checks isn't billed as CPU.
export const maxDuration = 240;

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
    const given = new URL(req.url).searchParams.get("reference");
    const reference = given ? parseKey(given, "reference") : Keypair.generate().publicKey;
    const tx = await buildContribute(parseKey(body.account, "wallet address"), parseKey(circle, "circle address"), reference);
    after(() => watchReference(reference).catch((e: unknown) => log(`pay watcher: ${String(e)}`)));
    const name = (await getChatForCircle(circle).catch(() => null))?.name;
    return json({ transaction: tx.transaction, message: `Your share for ${name ?? "your Kolopot circle"}` }, { headers: CORS });
  } catch (e) {
    if (e instanceof TxRefused) return json({ message: e.message }, { status: 400, headers: CORS });
    log(`POST /api/pay: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    return json({ message: "Something went wrong. Please try again." }, { status: 500, headers: CORS });
  }
}
