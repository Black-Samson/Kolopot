// Creates a small, real circle on devnet so the smoke script has something to read.
//
//   pnpm --filter @kolopot/core devnet:setup
//
// - Admin = your Solana CLI wallet (~/.config/solana/id.json, or SOLANA_KEYPAIR=path).
// - 3 test member wallets are generated once and kept in <repo>/keypairs/ (gitignored),
//   then topped up with a little devnet SOL from the admin wallet.
// - Real devnet USDC needs Circle's web faucet, so this uses a TEST mint ("test USDC",
//   6 decimals) that the admin creates and mints. The circle stores whichever mint it was
//   created with; the app itself uses NEXT_PUBLIC_USDC_MINT.
// - Runs a real flow through @kolopot/core's builders: create → 3 joins → round 1 fully
//   paid → payout → round 2 with 2 of 3 paid, so the circle shows who it's waiting on.
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildContributeTx,
  buildCreateCircleTx,
  buildJoinTx,
  buildPayoutTx,
  getConfig,
  type BuiltTx,
} from "../src/index";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const KEY_DIR = join(REPO, "keypairs");
const MEMBER_SOL = 0.05 * LAMPORTS_PER_SOL;
const TEST_USDC_PER_MEMBER = 100_000_000n; // 100 test USDC
const CONTRIBUTION = 10_000_000n; // 10 test USDC

const loadKeypair = (path: string) =>
  Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8")) as number[]));

function loadOrCreate(name: string): Keypair {
  const path = join(KEY_DIR, `${name}-keypair.json`);
  if (existsSync(path)) return loadKeypair(path);
  const kp = Keypair.generate();
  writeFileSync(path, JSON.stringify(Array.from(kp.secretKey)), { mode: 0o600 });
  return kp;
}

async function send(connection: Connection, built: BuiltTx, signer: Keypair, label: string) {
  built.transaction.sign(signer);
  const sig = await connection.sendRawTransaction(built.transaction.serialize());
  await connection.confirmTransaction(
    { signature: sig, blockhash: built.blockhash, lastValidBlockHeight: built.lastValidBlockHeight },
    "confirmed",
  );
  console.log(`  ✓ ${label}: ${sig}`);
}

async function main() {
  const cfg = getConfig();
  if (!cfg.solana.rpcUrl.includes("devnet")) throw new Error("Refusing to run: SOLANA_RPC_URL is not devnet");
  const connection = new Connection(cfg.solana.rpcUrl, "confirmed");
  const admin = loadKeypair(process.env.SOLANA_KEYPAIR ?? join(homedir(), ".config/solana/id.json"));
  mkdirSync(KEY_DIR, { recursive: true });
  const members = [1, 2, 3].map((i) => loadOrCreate(`devnet-member-${i}`));

  console.log(`Admin: ${admin.publicKey.toBase58()} (${(await connection.getBalance(admin.publicKey)) / LAMPORTS_PER_SOL} SOL)`);

  // 1. SOL for fees + token account rent.
  const topUp = new Transaction();
  for (const m of members) {
    const bal = await connection.getBalance(m.publicKey);
    if (bal < MEMBER_SOL / 2) {
      topUp.add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: m.publicKey, lamports: MEMBER_SOL - bal }));
    }
    console.log(`Member ${m.publicKey.toBase58()}`);
  }
  if (topUp.instructions.length) {
    const sig = await sendAndConfirmTransaction(connection, topUp, [admin], { commitment: "confirmed" });
    console.log(`  ✓ funded members with devnet SOL: ${sig}`);
  }

  // 2. Test USDC mint (created once, address kept in keypairs/devnet-test-usdc.json).
  const mintFile = join(KEY_DIR, "devnet-test-usdc.json");
  let mint: PublicKey;
  if (existsSync(mintFile)) {
    mint = new PublicKey((JSON.parse(readFileSync(mintFile, "utf8")) as { mint: string }).mint);
  } else {
    mint = await createMint(connection, admin, admin.publicKey, null, 6, undefined, { commitment: "confirmed" });
    writeFileSync(mintFile, JSON.stringify({ mint: mint.toBase58() }));
    console.log(`  ✓ created test USDC mint ${mint.toBase58()}`);
  }
  for (const m of members) {
    const ata = await getOrCreateAssociatedTokenAccount(connection, admin, mint, m.publicKey, false, "confirmed");
    if (ata.amount < CONTRIBUTION * 3n) {
      await mintTo(connection, admin, mint, ata.address, admin, TEST_USDC_PER_MEMBER, [], { commitment: "confirmed" });
    }
  }
  console.log(`Test USDC mint: ${mint.toBase58()} (each member holds ≥ 30 test USDC)`);

  // 3. A 3-member circle, weekly, 10 test USDC per round.
  const circleId = BigInt(Date.now());
  const created = await buildCreateCircleTx({
    connection,
    admin: admin.publicKey,
    circleId,
    contributionAmount: CONTRIBUTION,
    maxMembers: 3,
    periodSeconds: 7 * 24 * 60 * 60,
    mint,
  });
  await send(connection, created, admin, `create_circle (id ${circleId})`);
  const circle = created.circle;

  for (const [i, m] of members.entries()) {
    await send(connection, await buildJoinTx({ connection, circle, member: m.publicKey }), m, `member ${i + 1} joined`);
  }
  for (const [i, m] of members.entries()) {
    await send(connection, await buildContributeTx({ connection, circle, member: m.publicKey }), m, `round 1: member ${i + 1} paid`);
  }
  const payout = await buildPayoutTx({ connection, circle, payer: admin.publicKey });
  await send(connection, payout, admin, `round 1 pot released to ${payout.recipient.toBase58()}`);

  // Round 2: members 1 and 3 pay; member 2 (this round's recipient) hasn't yet.
  for (const i of [0, 2]) {
    const m = members[i]!;
    await send(connection, await buildContributeTx({ connection, circle, member: m.publicKey }), m, `round 2: member ${i + 1} paid`);
  }

  console.log(`\nCircle: ${circle.toBase58()}`);
  console.log(`Explorer: https://explorer.solana.com/address/${circle.toBase58()}?cluster=devnet`);
  console.log(`Next: pnpm --filter @kolopot/core smoke ${circle.toBase58()}`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
