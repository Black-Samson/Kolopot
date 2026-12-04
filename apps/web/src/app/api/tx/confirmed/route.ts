// After a join / contribute / payout confirms, the browser (or the Solana Pay watcher) posts
// the signature here. We never trust what the browser says happened: we fetch the
// transaction, decode the events our program emitted, re-read the circle, and only then
// announce it in the group. Each signature is announced once (processed_txs).
import { claimTx, releaseTx, SignatureSchema, type KolopotEvent } from "@kolopot/core";
import { z } from "zod";
import { waitForTxEvents } from "@/lib/server/events";
import { fail, json, readBody, serverError } from "@/lib/server/http";
import { getNotifier } from "@/lib/server/telegram";

const Body = z.object({ signature: SignatureSchema });

type Announced = Extract<KolopotEvent, { kind: "memberJoined" | "contributed" | "paidOut" }>;
const isAnnounced = (e: KolopotEvent): e is Announced => e.kind === "memberJoined" || e.kind === "contributed" || e.kind === "paidOut";

export async function POST(req: Request): Promise<Response> {
  const body = await readBody(req, Body);
  if (!body) return fail(400, "Something was missing from the request.");
  try {
    const r = await waitForTxEvents(body.signature);
    if (!r.ok) return fail(r.reason === "failed" ? 400 : 404, r.reason === "failed" ? "That transaction failed." : "We couldn't find that transaction yet.");
    const events = r.events.filter(isAnnounced);
    if (events.length === 0) return fail(400, "That isn't a Kolopot join, payment or payout.");

    if (!(await claimTx(body.signature))) return json({ ok: true, duplicate: true });
    try {
      const notifier = getNotifier();
      for (const e of events) {
        if (e.kind === "memberJoined") {
          await notifier.notifyMemberJoined({ circle: e.circle, member: e.member, slot: e.slot });
        } else if (e.kind === "contributed") {
          await notifier.notifyContribution({ circle: e.circle, wallet: e.member });
          // Sends only if the chain now says everyone has paid this round.
          await notifier.notifyRoundComplete({ circle: e.circle });
        } else {
          await notifier.notifyPayout({ circle: e.circle, paidRound: e.round, recipient: e.recipient, amount: e.amount });
        }
      }
    } catch (e) {
      await releaseTx(body.signature).catch(() => undefined);
      throw e;
    }
    return json({ ok: true, events: events.map((e) => e.kind) });
  } catch (e) {
    return serverError("POST /api/tx/confirmed", e);
  }
}
