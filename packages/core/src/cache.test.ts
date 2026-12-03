import { describe, expect, it, vi } from "vitest";
import { cached, createMemoryStore, type CacheStore } from "./cache";

describe("cached", () => {
  it("loads once, then serves from memory until the TTL passes", async () => {
    let t = 0;
    const now = () => new Date(t);
    const memoryStore = createMemoryStore();
    const load = vi.fn(async () => ({ v: t }));
    const opts = { memoryStore, persistentStore: null, now };

    expect((await cached("k", 60_000, load, opts)).payload).toEqual({ v: 0 });
    t = 59_999;
    expect((await cached("k", 60_000, load, opts)).payload).toEqual({ v: 0 });
    expect(load).toHaveBeenCalledTimes(1);
    t = 60_000;
    expect((await cached("k", 60_000, load, opts)).payload).toEqual({ v: 60_000 });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("reads a fresh value from the persistent store before loading", async () => {
    const persistentStore = createMemoryStore();
    await persistentStore.set("k", { payload: "stored", fetchedAt: new Date(1000) });
    const load = vi.fn(async () => "loaded");
    const e = await cached("k", 60_000, load, {
      memoryStore: createMemoryStore(),
      persistentStore,
      now: () => new Date(2000),
    });
    expect(e.payload).toBe("stored");
    expect(load).not.toHaveBeenCalled();
  });

  it("keeps working when the persistent store fails", async () => {
    const broken: CacheStore = {
      get: async () => {
        throw new Error("down");
      },
      set: async () => {
        throw new Error("down");
      },
    };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const e = await cached("k", 1000, async () => 42, { memoryStore: createMemoryStore(), persistentStore: broken });
    expect(e.payload).toBe(42);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("propagates load errors instead of passing off stale data", async () => {
    let t = 0;
    const opts = { memoryStore: createMemoryStore(), persistentStore: null, now: () => new Date(t) };
    await cached("k", 1000, async () => "old", opts);
    t = 5000;
    await expect(
      cached("k", 1000, async () => {
        throw new Error("CoinGecko down");
      }, opts),
    ).rejects.toThrow("CoinGecko down");
  });
});
