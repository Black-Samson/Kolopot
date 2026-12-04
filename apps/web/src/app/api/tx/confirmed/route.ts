// After a join / contribute / payout confirms, the browser posts the signature here and we
// announce it in the group (see lib/server/announce.ts for what is checked).
import { SignatureSchema } from "@kolopot/core";
import { z } from "zod";
import { announceTx } from "@/lib/server/announce";
import { fail, json, readBody, serverError } from "@/lib/server/http";

const Body = z.object({ signature: SignatureSchema });

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request.");
  try {
    const r = await announceTx(body.signature);
    if (r.ok) return json(r.duplicate ? { ok: true, duplicate: true } : { ok: true, events: r.events });
    if (r.reason === "failed") return fail(400, "That transaction failed.");
    if (r.reason === "not_found") return fail(404, "We couldn't find that transaction yet.");
    return fail(400, "That isn't a Kolopot join, payment or payout.");
  } catch (e) {
    return serverError("POST /api/tx/confirmed", e);
  }
}
