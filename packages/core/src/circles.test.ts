import BN from "bn.js";
import { Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { findCirclePda, toCircleView } from "./circles";

const PROGRAM = new PublicKey("GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz");
const admin = Keypair.generate().publicKey;
const mint = Keypair.generate().publicKey;
const m = [0, 1, 2].map(() => Keypair.generate().publicKey);

function raw(over: Partial<Parameters<typeof toCircleView>[1]> = {}) {
  return {
    admin,
    circleId: new BN(7),
    mint,
    contributionAmount: new BN(10_000_000),
    maxMembers: 3,
    members: m,
    periodSeconds: new BN(604_800),
    roundStartTs: new BN(1_764_000_000),
    currentRound: 1,
    paidMask: 0b101,
    status: { active: {} },
    bump: 255,
    ...over,
  } as Parameters<typeof toCircleView>[1];
}

describe("findCirclePda", () => {
  it("is deterministic and depends on admin and id", () => {
    const [a] = findCirclePda(admin, 1n, PROGRAM);
    expect(findCirclePda(admin, 1, PROGRAM)[0].equals(a)).toBe(true);
    expect(findCirclePda(admin, 2n, PROGRAM)[0].equals(a)).toBe(false);
  });
});

describe("toCircleView", () => {
  const address = Keypair.generate().publicKey;

  it("maps an active round: who paid, who it's waiting on, who's next", () => {
    const v = toCircleView(address, raw(), 20_000_000n);
    expect(v.status).toBe("active");
    expect(v.members.map((x) => x.paid)).toEqual([true, false, true]);
    expect(v.members.map((x) => x.received)).toEqual([true, false, false]);
    expect(v.waitingOn).toEqual([m[1]!.toBase58()]);
    expect(v.nextRecipient).toBe(m[1]!.toBase58());
    expect(v.members[1]!.isNextRecipient).toBe(true);
    expect(v.roundComplete).toBe(false);
    expect(v.potSize).toBe(30_000_000n);
    expect(v.collectedThisRound).toBe(20_000_000n);
    expect(v.circleId).toBe(7n);
    expect(v.roundStartedAt?.getTime()).toBe(1_764_000_000_000);
  });

  it("flags a complete round", () => {
    const v = toCircleView(address, raw({ paidMask: 0b111 }), 30_000_000n);
    expect(v.roundComplete).toBe(true);
    expect(v.waitingOn).toEqual([]);
  });

  it("maps an open circle with seats left", () => {
    const v = toCircleView(
      address,
      raw({ status: { open: {} }, members: [m[0]!], currentRound: 0, paidMask: 0, roundStartTs: new BN(0) }),
      0n,
    );
    expect(v.status).toBe("open");
    expect(v.seatsLeft).toBe(2);
    expect(v.nextRecipient).toBeNull();
    expect(v.waitingOn).toEqual([]);
    expect(v.roundStartedAt).toBeNull();
  });

  it("maps a completed circle", () => {
    const v = toCircleView(address, raw({ status: { completed: {} }, currentRound: 3, paidMask: 0 }), 0n);
    expect(v.status).toBe("completed");
    expect(v.members.every((x) => x.received && !x.paid)).toBe(true);
    expect(v.nextRecipient).toBeNull();
  });
});
