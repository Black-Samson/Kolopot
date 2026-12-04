"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { SendTransactionError, Transaction } from "@solana/web3.js";
import { useCallback } from "react";
import type { BuiltTxJson } from "./api";

// Plain-English versions of the program's errors (programs/kolopot/src/error.rs).
const PROGRAM_ERRORS: Record<string, string> = {
  CircleNotOpen: "This circle isn't taking new members.",
  CircleNotActive: "This circle isn't running right now.",
  CircleFull: "Sorry, the circle filled up before you joined.",
  AlreadyMember: "You're already in this circle.",
  NotMember: "This wallet isn't a member of the circle.",
  AlreadyPaidThisRound: "You've already paid this round.",
  RoundNotComplete: "Not everyone has paid yet, so the pot can't be released.",
  WrongRecipient: "The pot can only go to this round's member.",
};

function friendly(e: unknown, logs: string[] = []): Error {
  const text = [e instanceof Error ? e.message : String(e), ...logs].join("\n");
  if (/reject|cancel|declined/i.test(text)) return new Error("You cancelled it in your wallet. Nothing was sent.");
  const code = /Error Code: (\w+)/.exec(text)?.[1];
  if (code && PROGRAM_ERRORS[code]) return new Error(PROGRAM_ERRORS[code]);
  if (/insufficient (funds|lamports)|0x1\b|custom program error: 0x1\b/i.test(text)) {
    return new Error("Not enough funds in your wallet for this (USDC, or SOL for the network fee).");
  }
  if (/blockhash|expired/i.test(text)) return new Error("That took too long and expired. Please try again.");
  return new Error("The transaction didn't go through. Please try again.");
}

const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/**
 * Sign a server-built transaction with the connected wallet, send it to our RPC (devnet) and
 * wait for confirmation. Returns the signature. Errors are plain English.
 *
 * We sign with the wallet and send it ourselves (rather than asking the wallet to send it), so
 * it always goes to the cluster the app is configured for, whatever network the wallet shows.
 */
export function useKolopotTx() {
  const { connection } = useConnection();
  const { publicKey, signTransaction, sendTransaction } = useWallet();

  return useCallback(
    async (build: (account: string) => Promise<BuiltTxJson>): Promise<{ signature: string; built: BuiltTxJson }> => {
      if (!publicKey) throw new Error("Connect your wallet first.");
      const built = await build(publicKey.toBase58());
      const tx = Transaction.from(fromBase64(built.transaction));
      let signature: string;
      try {
        if (signTransaction) {
          const signed = await signTransaction(tx);
          signature = await connection.sendRawTransaction(signed.serialize(), { preflightCommitment: "confirmed" });
        } else {
          signature = await sendTransaction(tx, connection);
        }
      } catch (e) {
        const logs = e instanceof SendTransactionError ? ((await e.getLogs(connection).catch(() => [])) ?? []) : [];
        console.error(e, logs);
        throw friendly(e, logs);
      }
      const res = await connection.confirmTransaction(
        { signature, blockhash: built.blockhash, lastValidBlockHeight: built.lastValidBlockHeight },
        "confirmed",
      );
      if (res.value.err) throw friendly(JSON.stringify(res.value.err));
      return { signature, built };
    },
    [connection, publicKey, signTransaction, sendTransaction],
  );
}
