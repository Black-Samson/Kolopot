import "server-only";
// Watches a Solana Pay reference key for a while after a wallet fetched its transaction, and
// announces the payment in the group when it lands. This is what makes a QR scanned from the
// Telegram chat work with no Kolopot page open. Serverless-safe: it runs inside the same
// request (Next `after`, i.e. Vercel's waitUntil), not as a separate long-running process. Best effort (see Next's `after` docs): if it
// misses, nothing is lost, because who paid is always read from the chain (/status, pay page).
import { getConnection } from "@kolopot/core";
import type { PublicKey } from "@solana/web3.js";
import { announceTx } from "./announce";
import { log } from "./telegram";

export const WATCH_SECONDS = 180;
const EVERY_MS = 3_000;
/** Most watchers one server instance runs at once. Each polls the RPC every 3 s, and anyone can
 *  start one with a member's public address, so without a cap a flood of requests would burn
 *  the RPC and function quotas. A payment missed here still shows: who paid is read from the chain. */
export const MAX_WATCHERS = 20;
const watching = new Set<string>();

export async function watchReference(reference: PublicKey, seconds = WATCH_SECONDS): Promise<void> {
  const key = reference.toBase58();
  if (watching.has(key)) return; // the same reference is already being watched
  if (watching.size >= MAX_WATCHERS) {
    log(`pay watcher: ${MAX_WATCHERS} already running, not watching ${key}`);
    return;
  }
  watching.add(key);
  try {
    await watch(reference, seconds);
  } finally {
    watching.delete(key);
  }
}

async function watch(reference: PublicKey, seconds: number): Promise<void> {
  const connection = getConnection();
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, EVERY_MS));
    try {
      const sigs = await connection.getSignaturesForAddress(reference, { limit: 5 }, "confirmed");
      const ok = sigs.filter((s) => !s.err);
      if (ok.length === 0) continue;
      // Each request gets its own reference, so the first good signature is the payment.
      for (const s of ok) await announceTx(s.signature);
      return;
    } catch (e) {
      log(`pay watcher: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
