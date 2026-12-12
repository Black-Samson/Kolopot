// On-time record per member, computed only from the program's own events (no database):
//   - round 1 starts when the circle fills (the MemberJoined event with circleStarted);
//   - round N+1 starts when round N's pot is paid out (PaidOut with round N);
//   - a payment is on time if it lands within one period of its round's start.
// Only finished rounds (paid out) count. Payments whose block time is unknown aren't judged.
import type { KolopotEvent } from "./events";

export interface ReliabilityEntry {
  time: Date | null;
  events: KolopotEvent[];
}

export interface MemberRecord {
  wallet: string;
  /** Finished rounds this member was judged on (payment time known). */
  rounds: number;
  onTime: number;
}

export function memberReliability(entries: ReliabilityEntry[], periodSeconds: number): MemberRecord[] {
  const ordered = [...entries].filter((e) => e.time).sort((a, b) => a.time!.getTime() - b.time!.getTime());
  const starts = new Map<number, Date>(); // round index -> start time
  const finished = new Set<number>();
  const paid: Array<{ member: string; round: number; time: Date }> = [];
  const members: string[] = [];

  for (const e of ordered) {
    for (const ev of e.events) {
      if (ev.kind === "memberJoined") {
        if (!members.includes(ev.member)) members.push(ev.member);
        if (ev.circleStarted) starts.set(0, e.time!);
      } else if (ev.kind === "paidOut") {
        finished.add(ev.round);
        starts.set(ev.round + 1, e.time!);
      } else if (ev.kind === "contributed") {
        paid.push({ member: ev.member, round: ev.round, time: e.time! });
      }
    }
  }

  const periodMs = periodSeconds * 1000;
  return members.map((wallet) => {
    let rounds = 0;
    let onTime = 0;
    for (const round of finished) {
      const start = starts.get(round);
      const p = paid.find((x) => x.member === wallet && x.round === round);
      if (!start || !p) continue;
      rounds++;
      if (p.time.getTime() <= start.getTime() + periodMs) onTime++;
    }
    return { wallet, rounds, onTime };
  });
}
