// Remembers which transactions have already been verified and announced, so a payment that
// is reported twice (pay page + Solana Pay watcher, a retry, a double tap) is announced once.
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "./cache";
import { SignatureSchema } from "./events";

export interface TxLogStore {
  /** Record the signature. Returns false if it was already recorded. */
  claim(signature: string): Promise<boolean>;
  /** Forget it again (used when announcing failed, so a retry can try again). */
  release(signature: string): Promise<void>;
}

export function createMemoryTxLogStore(): TxLogStore {
  const seen = new Set<string>();
  return {
    async claim(signature) {
      if (seen.has(signature)) return false;
      seen.add(signature);
      return true;
    },
    async release(signature) {
      seen.delete(signature);
    },
  };
}

export function createSupabaseTxLogStore(db: SupabaseClient): TxLogStore {
  return {
    async claim(signature) {
      const { error } = await db.from("processed_txs").insert({ signature });
      if (error?.code === "23505") return false; // primary key already there
      if (error) throw new Error(`processed_txs insert failed: ${error.message}`);
      return true;
    },
    async release(signature) {
      const { error } = await db.from("processed_txs").delete().eq("signature", signature);
      if (error) throw new Error(`processed_txs delete failed: ${error.message}`);
    },
  };
}

let defaultStore: TxLogStore | undefined;

function getDefaultStore(): TxLogStore {
  if (!defaultStore) {
    const db = getSupabase();
    if (!db) throw new Error("The processed-transaction log needs Supabase: set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    defaultStore = createSupabaseTxLogStore(db);
  }
  return defaultStore;
}

/** True if this call recorded the signature first; false if it was already processed. */
export async function claimTx(signature: string, store: TxLogStore = getDefaultStore()): Promise<boolean> {
  return store.claim(SignatureSchema.parse(signature));
}

export async function releaseTx(signature: string, store: TxLogStore = getDefaultStore()): Promise<void> {
  await store.release(SignatureSchema.parse(signature));
}
