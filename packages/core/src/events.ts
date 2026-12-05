// Reads Kolopot events from a confirmed transaction. The web app calls this after a browser
// says "my transaction confirmed": we never trust what the browser claims happened, we fetch
// the transaction from the chain and decode the events our program emitted.
import { EventParser } from "@anchor-lang/core";
import type { Connection } from "@solana/web3.js";
import { z } from "zod";
import { getConnection, getProgram } from "./circles";

export type KolopotEvent =
  | { kind: "circleCreated"; circle: string; admin: string }
  | { kind: "memberJoined"; circle: string; member: string; slot: number; circleStarted: boolean }
  | { kind: "contributed"; circle: string; member: string; round: number; amount: bigint }
  | { kind: "paidOut"; circle: string; recipient: string; round: number; amount: bigint }
  | { kind: "circleCompleted"; circle: string }
  | { kind: "circleClosed"; circle: string };

export type TxEventsResult =
  | { ok: true; events: KolopotEvent[] }
  /** not_found: not (yet) visible at "confirmed"; failed: landed but the program returned an error. */
  | { ok: false; reason: "not_found" | "failed" };

/** base58 transaction signature (64 bytes → 87 or 88 characters). */
export const SignatureSchema = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{86,90}$/);

const str = (v: unknown) => String(v as { toString(): string });

/** Map one decoded Anchor event to our typed form. Unknown names are dropped. */
export function toKolopotEvent(name: string, data: Record<string, unknown>): KolopotEvent | null {
  switch (name) {
    case "circleCreated":
      return { kind: "circleCreated", circle: str(data.circle), admin: str(data.admin) };
    case "memberJoined":
      return {
        kind: "memberJoined",
        circle: str(data.circle),
        member: str(data.member),
        slot: Number(data.slot),
        circleStarted: Boolean(data.circleStarted),
      };
    case "contributed":
      return {
        kind: "contributed",
        circle: str(data.circle),
        member: str(data.member),
        round: Number(data.round),
        amount: BigInt(str(data.amount)),
      };
    case "paidOut":
      return {
        kind: "paidOut",
        circle: str(data.circle),
        recipient: str(data.recipient),
        round: Number(data.round),
        amount: BigInt(str(data.amount)),
      };
    case "circleCompleted":
      return { kind: "circleCompleted", circle: str(data.circle) };
    case "circleClosed":
      return { kind: "circleClosed", circle: str(data.circle) };
    default:
      return null;
  }
}

/**
 * Fetch a transaction at "confirmed" and decode the events emitted by the Kolopot program.
 * EventParser follows the invoke stack in the logs, so another program can't fake our events
 * by printing look-alike log lines.
 */
export async function getTxEvents(signature: string, connection: Connection = getConnection()): Promise<TxEventsResult> {
  SignatureSchema.parse(signature);
  const tx = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  if (!tx || !tx.meta) return { ok: false, reason: "not_found" };
  if (tx.meta.err) return { ok: false, reason: "failed" };
  return { ok: true, events: parseKolopotLogs(tx.meta.logMessages ?? [], connection) };
}

/** Decode our program's events from a transaction's log lines (follows the invoke stack). */
export function parseKolopotLogs(logs: string[], connection: Connection = getConnection()): KolopotEvent[] {
  const program = getProgram(connection);
  const parser = new EventParser(program.programId, program.coder);
  const events: KolopotEvent[] = [];
  for (const e of parser.parseLogs(logs)) {
    const ev = toKolopotEvent(e.name, e.data as Record<string, unknown>);
    if (ev) events.push(ev);
  }
  return events;
}
