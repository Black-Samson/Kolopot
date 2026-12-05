import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Connection } from "@solana/web3.js";
import { resetConfigForTests } from "./config";
import { clearHistoryCacheForTests, getCircleHistory, type DecodedTx, type TxEventStore } from "./history";

// Real devnet transactions of circle CMvu… (program GZdg…): create, then two joins.
const PROGRAM = "GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz";
const CIRCLE = "CMvu8UyAWxoGkJ5H9csSg7ASPc9dsxsYR29airqb37Sg";
const logs = (data: string, ix: string) => [
  `Program ${PROGRAM} invoke [1]`,
  `Program log: Instruction: ${ix}`,
  `Program data: ${data}`,
  `Program ${PROGRAM} success`,
];
const TXS = {
  join2: {
    sig: "3Y1hf5iLu5ny71hagZ4cPSGJrBBPp9ZdkP4NFXw1q9gpSPk2j2QGEpyGJW1krYFMEkcNiyVDSGFqr235s8JzdMS1",
    time: 1796441281,
    logs: logs("nMeVWMHLv9KozR2sYhD9b6XkFCMyej2VdAle4iWrmCKaVO5paWbY2YH11pBRr9u4YSIkVjFguK7F3bq7BFu7w+wivjyraTJ4AQE=", "JoinCircle"),
  },
  join1: {
    sig: "53SyYQMRkrP9k8qHViEbcDHDncwWFc4NoWEpaa5fFrawnh2HDbN2ySEFkz4rcvm4LickMMSKCk492Sz5ef4MVXnW",
    time: 1796428671,
    logs: logs("nMeVWMHLv9KozR2sYhD9b6XkFCMyej2VdAle4iWrmCKaVO5paWbY2QOMv9OGAvAZeQNpoy7zaqNVkGtV1wIshCEPy0wjKk8HAAA=", "JoinCircle"),
  },
  create: {
    sig: "33ZCWCysZ9oBi6g6hpXaGyrumyHsEyvqKXjmJgrk7YY1BfZQVmpUeg5DvHKaPB1p4P79TuFkgaxmKqozFWBtvANC",
    time: 1796428448,
    logs: logs(
      "0m7Xs/eR84eozR2sYhD9b6XkFCMyej2VdAle4iWrmCKaVO5paWbY2QOMv9OGAvAZeQNpoy7zaqNVkGtV1wIshCEPy0wjKk8HK7zNknVcDFs1cnj6eI6sHVyJyBFKQCiVRJdcFfxTpcy/CFY2Qqn3/AAnOAAAAAAAAoA6CQAAAAAA",
      "CreateCircle",
    ),
  },
};

type Tx = (typeof TXS)[keyof typeof TXS];

function fakeConnection(newestFirst: Tx[], opts: { failed?: string[] } = {}) {
  const conn = {
    rpcEndpoint: "https://api.devnet.solana.com",
    getSignaturesForAddress: vi.fn(async () =>
      newestFirst.map((t) => ({ signature: t.sig, blockTime: t.time, err: opts.failed?.includes(t.sig) ? { x: 1 } : null })),
    ),
    getTransaction: vi.fn(async (sig: string) => {
      const t = newestFirst.find((x) => x.sig === sig)!;
      return { blockTime: t.time, transaction: { signatures: [t.sig] }, meta: { err: null, logMessages: t.logs } };
    }),
  };
  return conn as unknown as Connection & typeof conn;
}

describe("getCircleHistory", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_KOLOPOT_PROGRAM_ID", PROGRAM);
    vi.stubEnv("NEXT_PUBLIC_USDC_MINT", "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
    resetConfigForTests();
    clearHistoryCacheForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    resetConfigForTests();
  });

  it("decodes events per transaction, newest first", async () => {
    const h = await getCircleHistory(CIRCLE, { store: null, connection: fakeConnection([TXS.join2, TXS.join1, TXS.create]) });
    expect(h.truncated).toBe(false);
    expect(h.entries.map((e) => [e.signature, e.events.map((x) => x.kind)])).toEqual([
      [TXS.join2.sig, ["memberJoined"]],
      [TXS.join1.sig, ["memberJoined"]],
      [TXS.create.sig, ["circleCreated"]],
    ]);
    expect(h.entries[0]!.events[0]).toMatchObject({ slot: 1, circleStarted: true });
    expect(h.entries[1]!.events[0]).toMatchObject({ slot: 0, circleStarted: false });
    expect(h.entries[0]!.time?.getTime()).toBe(TXS.join2.time * 1000);
  });

  it("skips failed transactions and events for other circles", async () => {
    const conn = fakeConnection([TXS.join2, TXS.join1], { failed: [TXS.join1.sig] });
    const h = await getCircleHistory(CIRCLE, { store: null, connection: conn });
    expect(h.entries.map((e) => e.signature)).toEqual([TXS.join2.sig]);
    const other = await getCircleHistory("G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt", { store: null, connection: fakeConnection([TXS.join2]) });
    expect(other.entries).toEqual([]);
  });

  it("only fetches transactions it hasn't decoded yet, and retries on 429", { timeout: 10_000 }, async () => {
    const conn = fakeConnection([TXS.join1, TXS.create]);
    await getCircleHistory(CIRCLE, { store: null, connection: conn });
    expect(conn.getTransaction).toHaveBeenCalledTimes(2);

    const next = fakeConnection([TXS.join2, TXS.join1, TXS.create]);
    const real = next.getTransaction.getMockImplementation()!;
    next.getTransaction.mockImplementationOnce(async () => {
      throw new Error("failed to get transaction: Too many requests for a specific RPC call");
    });
    next.getTransaction.mockImplementation(real);
    const h = await getCircleHistory(CIRCLE, { store: null, connection: next });
    expect(h.entries.map((e) => e.signature)).toEqual([TXS.join2.sig, TXS.join1.sig, TXS.create.sig]);
    // Only the new signature was asked for (once refused, once served).
    expect(next.getTransaction.mock.calls.map((c) => c[0])).toEqual([TXS.join2.sig, TXS.join2.sig]);
  });

  it("reads decoded transactions from the shared store and saves new ones", async () => {
    const saved = new Map<string, DecodedTx>();
    const store: TxEventStore = {
      getMany: async (sigs) => new Map([...saved].filter(([k]) => sigs.includes(k))),
      putMany: async (m) => void m.forEach((v, k) => saved.set(k, v)),
    };
    const first = fakeConnection([TXS.join2, TXS.join1, TXS.create]);
    await getCircleHistory(CIRCLE, { store, connection: first });
    expect(first.getTransaction).toHaveBeenCalledTimes(3);
    expect(saved.size).toBe(3);

    clearHistoryCacheForTests(); // a new server instance
    const second = fakeConnection([TXS.join2, TXS.join1, TXS.create]);
    const h = await getCircleHistory(CIRCLE, { store, connection: second });
    expect(second.getTransaction).not.toHaveBeenCalled();
    expect(h.entries[0]!.events[0]).toMatchObject({ kind: "memberJoined", slot: 1 });
  });
});
