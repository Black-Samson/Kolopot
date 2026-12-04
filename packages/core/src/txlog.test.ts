import { describe, expect, it } from "vitest";
import { claimTx, createMemoryTxLogStore, releaseTx } from "./txlog";

const SIG = "5FyyJRgT" + "1".repeat(80);

describe("tx log", () => {
  it("claims a signature once, and again after release", async () => {
    const store = createMemoryTxLogStore();
    expect(await claimTx(SIG, store)).toBe(true);
    expect(await claimTx(SIG, store)).toBe(false);
    await releaseTx(SIG, store);
    expect(await claimTx(SIG, store)).toBe(true);
  });

  it("refuses something that isn't a signature", async () => {
    await expect(claimTx("not-a-sig", createMemoryTxLogStore())).rejects.toThrow();
  });
});
