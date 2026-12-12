// Cache for CoinGecko responses. Supabase table rate_cache (key, payload jsonb, fetched_at)
// when Supabase is configured, otherwise in-process memory. A memory layer always sits in
// front so a warm serverless instance doesn't hit the database on every request.
import { createHash } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getConfig } from "./config";

export interface CacheEntry<T> {
  payload: T;
  fetchedAt: Date;
}

export interface CacheStore {
  get<T>(key: string): Promise<CacheEntry<T> | null>;
  set<T>(key: string, entry: CacheEntry<T>): Promise<void>;
}

export function createMemoryStore(): CacheStore {
  const map = new Map<string, CacheEntry<unknown>>();
  return {
    async get<T>(key: string) {
      return (map.get(key) as CacheEntry<T> | undefined) ?? null;
    },
    async set<T>(key: string, entry: CacheEntry<T>) {
      map.set(key, entry);
    },
  };
}

export function createSupabaseStore(db: SupabaseClient): CacheStore {
  return {
    async get<T>(key: string) {
      const { data, error } = await db
        .from("rate_cache")
        .select("payload, fetched_at")
        .eq("key", key)
        .maybeSingle();
      if (error) throw new Error(`rate_cache read failed: ${error.message}`);
      if (!data) return null;
      return { payload: data.payload as T, fetchedAt: new Date(data.fetched_at as string) };
    },
    async set<T>(key: string, entry: CacheEntry<T>) {
      const { error } = await db
        .from("rate_cache")
        .upsert({ key, payload: entry.payload, fetched_at: entry.fetchedAt.toISOString() });
      if (error) throw new Error(`rate_cache write failed: ${error.message}`);
    },
  };
}

let supabase: SupabaseClient | null | undefined;

/** Server-side Supabase client (service role), or null when Supabase isn't configured. */
export function getSupabase(): SupabaseClient | null {
  if (supabase === undefined) {
    const cfg = getConfig().supabase;
    supabase = cfg
      ? createClient(cfg.url, cfg.serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  }
  return supabase;
}

const memory = createMemoryStore();
let persistent: CacheStore | null | undefined;

function getPersistentStore(): CacheStore | null {
  if (persistent === undefined) {
    const db = getSupabase();
    persistent = db ? createSupabaseStore(db) : null;
  }
  return persistent;
}

export interface CachedOptions {
  /** Override stores (tests). Defaults: memory + Supabase if configured. */
  memoryStore?: CacheStore;
  persistentStore?: CacheStore | null;
  now?: () => Date;
}

/**
 * Return the cached value for `key` if younger than `ttlMs`, else call `load` and store it.
 * If the persistent store fails, it logs and carries on with memory only.
 * If `load` fails and a stale value exists, the error is still thrown: callers decide whether
 * old data is acceptable (we never silently pass stale data off as fresh).
 */
export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  opts: CachedOptions = {},
): Promise<CacheEntry<T>> {
  const mem = opts.memoryStore ?? memory;
  const db = opts.persistentStore === undefined ? getPersistentStore() : opts.persistentStore;
  const now = opts.now ?? (() => new Date());
  const fresh = (e: CacheEntry<T> | null): e is CacheEntry<T> =>
    !!e && now().getTime() - e.fetchedAt.getTime() < ttlMs;

  const inMemory = await mem.get<T>(key);
  if (fresh(inMemory)) return inMemory;

  if (db) {
    try {
      const stored = await db.get<T>(key);
      if (fresh(stored)) {
        await mem.set(key, stored);
        return stored;
      }
    } catch (e) {
      console.warn(`[kolopot] ${e instanceof Error ? e.message : "rate cache read failed"}; using memory cache`);
    }
  }

  const entry: CacheEntry<T> = { payload: await load(), fetchedAt: now() };
  await mem.set(key, entry);
  if (db) {
    try {
      await db.set(key, entry);
    } catch (e) {
      console.warn(`[kolopot] ${e instanceof Error ? e.message : "rate cache write failed"}`);
    }
  }
  return entry;
}

/** Short fingerprint of a response (first 12 hex chars of SHA-256 of its JSON), to show which data a page used. */
export function hashPayload(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 12);
}
