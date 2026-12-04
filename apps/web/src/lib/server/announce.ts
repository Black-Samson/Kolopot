import "server-only";
// Announce a confirmed join / contribute / payout in the circle's group. Shared by
// /api/tx/confirmed (the page reports a signature) and the Solana Pay watcher (the server
// finds the signature itself). We never trust the caller: the transaction is fetched, our
// program's events decoded, the circle re-read, and each signature announced only once.
import { claimTx, releaseTx, type KolopotEvent } from "@kolopot/core";
import { waitForTxEvents } from "./events";
import { getNotifier } from "./telegram";

type Announced = Extract<KolopotEvent, { kind: "memberJoined" | "contributed" | "paidOut" }>;
const isAnnounced = (e: KolopotEvent): e is Announced => e.kind === "memberJoined" || e.kind === "contributed" || e.kind === "paidOut";

export type AnnounceResult =
  | { ok: true; duplicate: boolean; events: Announced["kind"][] }
  | { ok: false; reason: "not_found" | "failed" | "not_kolopot" };

export async function announceTx(signature: string): Promise<AnnounceResult> {
  const r = await waitForTxEvents(signature);
  if (!r.ok) return r;
  const events = r.events.filter(isAnnounced);
  if (events.length === 0) return { ok: false, reason: "not_kolopot" };

  if (!(await claimTx(signature))) return { ok: true, duplicate: true, events: events.map((e) => e.kind) };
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
    await releaseTx(signature).catch(() => undefined);
    throw e;
  }
  return { ok: true, duplicate: false, events: events.map((e) => e.kind) };
}
