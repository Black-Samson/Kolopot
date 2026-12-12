import { describe, expect, it } from "vitest";
import type { KolopotEvent } from "./events";
import { memberReliability } from "./reliability";

const C = "Circle1111111111111111111111111111111111111";
const DAY = 86_400_000;
const t0 = Date.UTC(2026, 11, 1);
const at = (days: number) => new Date(t0 + days * DAY);
const joined = (member: string, slot: number, circleStarted = false): KolopotEvent => ({ kind: "memberJoined", circle: C, member, slot, circleStarted });
const paid = (member: string, round: number): KolopotEvent => ({ kind: "contributed", circle: C, member, round, amount: 1n });
const out = (round: number, recipient: string): KolopotEvent => ({ kind: "paidOut", circle: C, recipient, round, amount: 2n });

describe("memberReliability", () => {
  it("counts on-time payments per finished round, measured from each round's start", () => {
    const week = 7 * 86400;
    const r = memberReliability(
      [
        { time: at(0), events: [joined("A", 0)] },
        { time: at(0), events: [joined("B", 1, true)] }, // round 1 starts day 0
        { time: at(1), events: [paid("A", 0)] },
        { time: at(9), events: [paid("B", 0)] }, // 9 days: late
        { time: at(9), events: [out(0, "A")] }, // round 2 starts day 9
        { time: at(10), events: [paid("A", 1)] },
        { time: at(15), events: [paid("B", 1)] },
        { time: at(15), events: [out(1, "B")] },
      ],
      week,
    );
    expect(r).toEqual([
      { wallet: "A", rounds: 2, onTime: 2 },
      { wallet: "B", rounds: 2, onTime: 1 },
    ]);
  });

  it("ignores the unfinished round and payments with unknown times", () => {
    const r = memberReliability(
      [
        { time: at(0), events: [joined("A", 0), joined("B", 1, true)] },
        { time: null, events: [paid("A", 0)] },
        { time: at(1), events: [paid("B", 0)] },
        { time: at(1), events: [out(0, "A")] },
        { time: at(2), events: [paid("A", 1)] }, // round 2 not paid out yet
      ],
      7 * 86400,
    );
    expect(r).toEqual([
      { wallet: "A", rounds: 0, onTime: 0 },
      { wallet: "B", rounds: 1, onTime: 1 },
    ]);
  });
});
