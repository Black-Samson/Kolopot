// A circle's on-chain history: every successful transaction that touched the circle account,
// with the Kolopot events it emitted. Read from the chain (signatures for the circle address,
// then the transactions themselves), never from Supabase.
import { PublicKey, type Connection, type ConfirmedSignatureInfo } from "@solana/web3.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./cache";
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
  /** Shared store of decoded transactions. Default: Supabase's rate_cache table when configured. */
  store?: TxEventStore | null;
}

/**
 * Decoded transactions shared between server instances. A confirmed transaction never changes,
 * so it only ever needs fetching from the RPC once. This is a cache: the data is the chain's,
 * and anything missing is simply read from the chain again.
 */
export interface TxEventStore {
  getMany(signatures: string[]): Promise<Map<string, DecodedTx>>;
  putMany(entries: Map<string, DecodedTx>): Promise<void>;
}

const storeKey = (sig: string) => `tx_events:v1:${sig}`;

type StoredEvent = Record<string, string | number | boolean>;
const toStored = (e: KolopotEvent): StoredEvent =>
  Object.fromEntries(Object.entries(e).map(([k, v]) => [k, typeof v === "bigint" ? `${v}n` : v])) as StoredEvent;
const fromStored = (e: StoredEvent): KolopotEvent =>
  Object.fromEntries(
    Object.entries(e).map(([k, v]) => [k, typeof v === "string" && /^\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v]),
  ) as unknown as KolopotEvent;

export function createSupabaseTxEventStore(db: SupabaseClient): TxEventStore {
  return {
    async getMany(signatures) {
      const out = new Map<string, DecodedTx>();
      for (let i = 0; i < signatures.length; i += 100) {
        const keys = signatures.slice(i, i + 100).map(storeKey);
        const { data, error } = await db.from("rate_cache").select("key, payload").in("key", keys);
        if (error) throw new Error(`rate_cache read failed: ${error.message}`);
        for (const row of data ?? []) {
          const p = row.payload as { failed: boolean; blockTime: number | null; events: StoredEvent[] };
          out.set(String(row.key).slice(storeKey("").length), { failed: p.failed, blockTime: p.blockTime, events: p.events.map(fromStored) });
        }
      }
      return out;
    },
    async putMany(entries) {
      if (entries.size === 0) return;
      const now = new Date().toISOString();
      const rows = [...entries].map(([sig, tx]) => ({
        key: storeKey(sig),
        payload: { failed: tx.failed, blockTime: tx.blockTime, events: tx.events.map(toStored) },
        fetched_at: now,
      }));
      const { error } = await db.from("rate_cache").upsert(rows);
      if (error) throw new Error(`rate_cache write failed: ${error.message}`);
    },
  };
}

function defaultStore(): TxEventStore | null {
  const db = getSupabase();
  return db ? createSupabaseTxEventStore(db) : null;
}

const PAGE = 100;
// Public devnet allows ~10 getTransaction calls per 10 s per IP (measured 5 Dec 2026), so stay
// gentle there. A dedicated RPC (e.g. Helius, ~10 requests/s on the free plan) can take more.
const isPublicSolanaRpc = (endpoint: string) => /(^|\.)solana\.com$/.test(new URL(endpoint).hostname);
const concurrencyFor = (endpoint: string) => (isPublicSolanaRpc(endpoint) ? 2 : 4);

export interface DecodedTx {
  failed: boolean;
  blockTime: number | null;
  events: KolopotEvent[];
}

// Per server instance. Bounded so a long-lived process can't grow it forever.
const txCache = new Map<string, DecodedTx>();
const TX_CACHE_MAX = 5000;

function remember(sig: string, tx: DecodedTx) {
  if (txCache.size >= TX_CACHE_MAX) txCache.delete(txCache.keys().next().value!);
  txCache.set(sig, tx);
}

/** For tests. */
export function clearHistoryCacheForTests(): void {
  txCache.clear();
}

const isRateLimit = (e: unknown) => /429|too many requests/i.test(e instanceof Error ? e.message : String(e));

async function withBackoff<T>(fn: () => Promise<T>, tries = 5): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (!isRateLimit(e) || attempt >= tries - 1) throw e;
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt)); // 1, 2, 4, 8 s
    }
  }
}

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


  // 2. The transactions. Confirmed transactions never change, so decoded results are kept per
  // signature and a refresh only fetches the new ones. Small batches with backoff: public RPCs
  // count every transaction in a batch and answer 429 quickly.
  const me = address.toBase58();
  let missing = ok.filter((s) => !txCache.has(s.signature)).map((s) => s.signature);
  const store = opts.store === undefined ? defaultStore() : opts.store;
  if (store && missing.length) {
    try {
      for (const [sig, tx] of await store.getMany(missing)) remember(sig, tx);
      missing = missing.filter((sig) => !txCache.has(sig));
    } catch (e) {
      console.warn(`[kolopot] ${e instanceof Error ? e.message : String(e)}`); // the chain still answers
    }
  }
  const fetched = new Map<string, DecodedTx>();
  // One request per transaction, a few at a time: the public devnet RPC rejects bursts and
  // batches of getTransaction quickly, but serves a steady trickle.
  let next = 0;
  const worker = async () => {
    while (next < missing.length) {
      const sig = missing[next++]!;
      const tx = await withBackoff(() =>
        connection.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }),
      );
      if (!tx) continue; // not visible yet; try again next time
      const decoded: DecodedTx = {
        failed: !tx.meta || tx.meta.err !== null,
        blockTime: tx.blockTime ?? null,
        events: tx.meta ? parseKolopotLogs(tx.meta.logMessages ?? [], connection) : [],
      };
      remember(sig, decoded);
      fetched.set(sig, decoded);
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(concurrencyFor(connection.rpcEndpoint), missing.length) }, worker));
  } finally {
    // Save what we did get, even if a later fetch failed, so the next try starts further on.
    if (store && fetched.size) {
      await store.putMany(fetched).catch((e: unknown) => console.warn(`[kolopot] ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  const entries: CircleHistoryEntry[] = [];
  for (const info of ok) {
    const tx = txCache.get(info.signature);
    if (!tx || tx.failed) continue;
    const events = tx.events.filter((e) => e.circle === me);
    if (events.length === 0) continue;
    const t = tx.blockTime ?? info.blockTime;
    entries.push({ signature: info.signature, time: typeof t === "number" ? new Date(t * 1000) : null, events });
  }
  return { entries, truncated };
}
