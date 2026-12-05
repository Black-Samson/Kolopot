import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Connection } from "@solana/web3.js";
import { resetConfigForTests } from "./config";
import { getCircleHistory } from "./history";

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

function fakeConnection(newestFirst: Tx[], opts: { shuffle?: boolean; failed?: string[] } = {}) {
  const conn = {
    getSignaturesForAddress: vi.fn(async () =>
      newestFirst.map((t) => ({ signature: t.sig, blockTime: t.time, err: opts.failed?.includes(t.sig) ? { x: 1 } : null })),
    ),
    getTransactions: vi.fn(async (sigs: string[]) => {
      const out = sigs.map((s) => {
        const t = newestFirst.find((x) => x.sig === s)!;
        return { blockTime: t.time, transaction: { signatures: [t.sig] }, meta: { err: null, logMessages: t.logs } };
      });
      // RPC batch responses can come back in any order.
      return opts.shuffle ? [...out].reverse() : out;
    }),
  };
  return conn as unknown as Connection & typeof conn;
}

describe("getCircleHistory", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_KOLOPOT_PROGRAM_ID", PROGRAM);
    vi.stubEnv("NEXT_PUBLIC_USDC_MINT", "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU");
    resetConfigForTests();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    resetConfigForTests();
  });

  it("decodes events per transaction, newest first", async () => {
    const h = await getCircleHistory(CIRCLE, { connection: fakeConnection([TXS.join2, TXS.join1, TXS.create]) });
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

  it("matches transactions by signature when the batch comes back out of order", async () => {
    const h = await getCircleHistory(CIRCLE, { connection: fakeConnection([TXS.join2, TXS.join1, TXS.create], { shuffle: true }) });
    expect(h.entries.map((e) => e.signature)).toEqual([TXS.join2.sig, TXS.join1.sig, TXS.create.sig]);
    expect(h.entries[0]!.events[0]).toMatchObject({ kind: "memberJoined", slot: 1 });
    expect(h.entries[2]!.events[0]!.kind).toBe("circleCreated");
    expect(h.entries[2]!.time?.getTime()).toBe(TXS.create.time * 1000);
  });

  it("skips failed transactions and events for other circles", async () => {
    const conn = fakeConnection([TXS.join2, TXS.join1], { failed: [TXS.join1.sig] });
    const h = await getCircleHistory(CIRCLE, { connection: conn });
    expect(h.entries.map((e) => e.signature)).toEqual([TXS.join2.sig]);
    const other = await getCircleHistory("G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt", { connection: fakeConnection([TXS.join2]) });
    expect(other.entries).toEqual([]);
  });
});
