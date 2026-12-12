// After a website create_circle confirms: check it on-chain against the signed ticket, then
// save the circle's name, goal and private flag. Never trusts the browser:
//   - the ticket's HMAC proves our server built this circle for this admin with these labels;
//   - the transaction's CircleCreated event must name the ticket's circle and admin;
//   - the circle account on-chain must have that admin, mint, amount, seats and period.
import { getCircle, getCircleProfile, saveCircleProfile, SignatureSchema } from "@kolopot/core";
import { z } from "zod";
import { waitForTxEvents } from "@/lib/server/events";
import { fail, json, readBody, serverError } from "@/lib/server/http";
import { verifyTicket } from "@/lib/server/web-create";
import { webUrl } from "@/lib/server/web-url";

const Body = z.object({ signature: SignatureSchema, ticket: z.string().max(4000) });

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request. Please reload the page.");
  try {
    const t = verifyTicket(body.ticket);
    if (!t) return fail(400, "This create request has expired. Please fill in the form again.");

    const r = await waitForTxEvents(body.signature);
    if (!r.ok) {
      return fail(400, r.reason === "failed" ? "That transaction failed, so no circle was created." : "We couldn't find that transaction yet. Please try again in a moment.");
    }
    const created = r.events.find((e) => e.kind === "circleCreated");
    if (!created || created.circle !== t.circle || created.admin !== t.admin) return fail(400, "That transaction didn't create this circle.");

    const c = await getCircle(t.circle);
    if (!c) return fail(400, "We couldn't find the new circle on-chain.");
    if (
      c.admin !== t.admin ||
      c.mint !== t.mint ||
      c.contributionAmount !== BigInt(t.amount) ||
      c.maxMembers !== t.members ||
      c.periodSeconds !== t.periodSeconds
    ) {
      return fail(400, "This circle's settings don't match what was chosen.");
    }

    const saved = await saveCircleProfile({ circle: t.circle, adminWallet: t.admin, name: t.name, goal: t.goal, isPrivate: t.isPrivate });
    if (!saved) {
      const existing = await getCircleProfile(t.circle);
      if (existing?.adminWallet !== t.admin) return fail(409, "This circle already has a name.");
    }
    const inviteUrl = `${webUrl()}/c/${t.circle}/join`;
    return json({ ok: true, circle: t.circle, inviteUrl });
  } catch (e) {
    return serverError("POST /api/web/circles/confirm", e);
  }
}
