import "server-only";
import { getTxEvents, type TxEventsResult } from "@kolopot/core";

/**
 * Read a transaction's Kolopot events. The browser calls us right after its own
 * confirmation, and our RPC node can lag a moment behind, so retry "not found" briefly.
 */
export async function waitForTxEvents(signature: string, tries = 8): Promise<TxEventsResult> {
  let r: TxEventsResult = { ok: false, reason: "not_found" };
  for (let i = 0; i < tries; i++) {
    r = await getTxEvents(signature);
    if (r.ok || r.reason !== "not_found") return r;
    await new Promise((res) => setTimeout(res, 1000));
  }
  return r;
}
