import { describe, expect, it } from "vitest";
import { SignatureSchema, toKolopotEvent } from "./events";

const C = "G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt";
const W = "BrkdMBaD68B8Zcgpixz2Z1voSqwRsoUBHzcwZTE9mVAi";
// Stand-ins for what Anchor's coder returns: PublicKey/BN objects with toString().
const pk = (s: string) => ({ toString: () => s });
const bn = (n: bigint) => ({ toString: () => n.toString() });

describe("toKolopotEvent", () => {
  it("maps contributed with a bigint amount", () => {
    expect(toKolopotEvent("contributed", { circle: pk(C), member: pk(W), round: 1, amount: bn(10_000_000n), paidMask: 5 })).toEqual({
      kind: "contributed",
      circle: C,
      member: W,
      round: 1,
      amount: 10_000_000n,
    });
  });

  it("maps paidOut and memberJoined", () => {
    expect(toKolopotEvent("paidOut", { circle: pk(C), recipient: pk(W), round: 0, amount: bn(30_000_000n) })).toMatchObject({
      kind: "paidOut",
      recipient: W,
      amount: 30_000_000n,
    });
    expect(toKolopotEvent("memberJoined", { circle: pk(C), member: pk(W), slot: 2, circleStarted: true })).toMatchObject({
      kind: "memberJoined",
      slot: 2,
      circleStarted: true,
    });
  });

  it("drops unknown events", () => {
    expect(toKolopotEvent("somethingElse", {})).toBeNull();
  });
});

describe("SignatureSchema", () => {
  it("accepts base58 signatures and rejects junk", () => {
    const sig = "5FyyJRgT" + "1".repeat(80);
    expect(SignatureSchema.safeParse(sig).success).toBe(true);
    expect(SignatureSchema.safeParse("abc").success).toBe(false);
    expect(SignatureSchema.safeParse("0".repeat(88)).success).toBe(false); // 0 isn't base58
  });
});
