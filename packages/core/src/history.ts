// A circle's on-chain history: every successful transaction that touched the circle account,
// with the Kolopot events it emitted. Read from the chain (signatures for the circle address,
// then the transactions themselves), never from Supabase.
import { PublicKey, type Connection, type ConfirmedSignatureInfo } from "@solana/web3.js";
import { getConnection } from "./circles";
import { parseKolopotLogs, type KolopotEvent } from "./events";

export interface CircleHistoryEntry {
  signature: string;
  /** Block time, or null if the cluster didn't report one. */
  time: Date | null;
  /** Events about this circle emitted in that transaction (oldest first within the tx). */
  events: KolopotEvent[];
}

export interface CircleHistory {
  /** Newest first. */
  entries: CircleHistoryEntry[];
  /** True if the circle has more transactions than `maxTransactions`: older ones are left out. */
  truncated: boolean;
}

export interface HistoryOptions {
  /** Upper bound on transactions read (newest first). Default 500. */
  maxTransactions?: number;
  connection?: Connection;
}

const PAGE = 100;

/**
 * Read the circle's transaction history. Failed transactions are skipped; transactions with no
 * Kolopot event for this circle (e.g. someone sending tokens to it) are skipped too.
 */
export async function getCircleHistory(circle: PublicKey | string, opts: HistoryOptions = {}): Promise<CircleHistory> {
  const connection = opts.connection ?? getConnection();
  const address = typeof circle === "string" ? new PublicKey(circle) : circle;
  const max = opts.maxTransactions ?? 500;

  // 1. Signatures, newest first, paged.
  const sigs: ConfirmedSignatureInfo[] = [];
  let before: string | undefined;
  let truncated = false;
  for (;;) {
    const page = await connection.getSignaturesForAddress(address, { limit: PAGE, before }, "confirmed");
    sigs.push(...page);
    if (page.length < PAGE) break;
    if (sigs.length >= max) {
      truncated = true;
      break;
    }
    before = page[page.length - 1]!.signature;
  }
  const ok = sigs.slice(0, max).filter((s) => s.err === null);

  // 2. The transactions, in batches (one JSON-RPC batch request each).
  const entries: CircleHistoryEntry[] = [];
  const me = address.toBase58();
  for (let i = 0; i < ok.length; i += PAGE) {
    const chunk = ok.slice(i, i + PAGE);
    const txs = await connection.getTransactions(
      chunk.map((s) => s.signature),
      { commitment: "confirmed", maxSupportedTransactionVersion: 0 },
    );
    // Batch responses aren't guaranteed to come back in request order (seen on devnet), so
    // match each transaction by its own signature, never by position.
    const bySig = new Map<string, (typeof txs)[number]>();
    for (const tx of txs) {
      const sig = tx?.transaction.signatures[0];
      if (sig) bySig.set(sig, tx);
    }
    for (const info of chunk) {
      const tx = bySig.get(info.signature);
      if (!tx?.meta || tx.meta.err) continue;
      const events = parseKolopotLogs(tx.meta.logMessages ?? [], connection).filter((e) => e.circle === me);
      if (events.length === 0) continue;
      const t = tx.blockTime ?? info.blockTime;
      entries.push({ signature: info.signature, time: typeof t === "number" ? new Date(t * 1000) : null, events });
    }
  }
  return { entries, truncated };
}
