// One-time setup for the devnet test-USDC faucet.
//
//   pnpm --filter @kolopot/core faucet:setup
//
// - Creates a NEW keypair just for the faucet (not your main wallet) and a new 6-decimal
//   "test USDC" mint whose mint authority is that keypair.
// - Sends it 1 devnet SOL from your Solana CLI wallet (~/.config/solana/id.json or
//   SOLANA_KEYPAIR=path) so it can pay fees, token-account rent and small SOL top-ups.
// - Writes FAUCET_SECRET_KEY and NEXT_PUBLIC_TEST_USDC_MINT into the repo-root .env.
//   The secret is never printed. .env is gitignored.
// - Run again later to top the faucet back up; it reuses what's in .env.
// - Refuses to run unless the RPC's genesis hash is devnet's.
import { createMint } from "@solana/spl-token";
import {
  Connection,
  Keypair,
  LAMPORTS_PER_SOL,
  sendAndConfirmTransaction,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import bs58 from "bs58";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEVNET_GENESIS_HASH, getConfig, parseSecretKey } from "../src/index";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const ENV_FILE = join(REPO, ".env");
const TARGET_LAMPORTS = 1 * LAMPORTS_PER_SOL;

/** Set KEY=value in .env: replace the line if it exists, else append. Never echoes values. */
function setEnvVar(key: string, value: string) {
  const text = readFileSync(ENV_FILE, "utf8");
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  const next = re.test(text) ? text.replace(re, line) : `${text.replace(/\n*$/, "\n")}${line}\n`;
  writeFileSync(ENV_FILE, next, { mode: 0o600 });
}

async function main() {
  const cfg = getConfig();
  const connection = new Connection(cfg.solana.rpcUrl, "confirmed");
  if ((await connection.getGenesisHash()) !== DEVNET_GENESIS_HASH) {
    throw new Error("SOLANA_RPC_URL is not a devnet RPC. The faucet is devnet only.");
  }
  if (cfg.solana.cluster !== "devnet") setEnvVar("NEXT_PUBLIC_SOLANA_CLUSTER", "devnet");

  const adminPath = process.env.SOLANA_KEYPAIR ?? join(homedir(), ".config/solana/id.json");
  const admin = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(adminPath, "utf8")) as number[]));

  let faucet: Keypair;
  if (cfg.faucet) {
    faucet = parseSecretKey(cfg.faucet.secretKey);
    console.log(`Using the faucet key already in .env (public key ${faucet.publicKey.toBase58()}).`);
  } else {
    faucet = Keypair.generate();
    setEnvVar("FAUCET_SECRET_KEY", bs58.encode(faucet.secretKey));
    console.log(`Created a new faucet key (public key ${faucet.publicKey.toBase58()}). Secret saved to .env, not shown.`);
  }

  const balance = await connection.getBalance(faucet.publicKey);
  if (balance < TARGET_LAMPORTS) {
    const lamports = TARGET_LAMPORTS - balance;
    await sendAndConfirmTransaction(
      connection,
      new Transaction().add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: faucet.publicKey, lamports })),
      [admin],
    );
    console.log(`Topped the faucet up to 1 SOL from your CLI wallet (${admin.publicKey.toBase58()}).`);
  } else {
    console.log(`Faucet already has ${(balance / LAMPORTS_PER_SOL).toFixed(3)} SOL.`);
  }

  if (cfg.solana.testUsdcMint && cfg.faucet) {
    console.log(`Test USDC mint: ${cfg.solana.testUsdcMint.toBase58()} (already in .env).`);
  } else {
    const mint = await createMint(connection, faucet, faucet.publicKey, null, 6);
    setEnvVar("NEXT_PUBLIC_TEST_USDC_MINT", mint.toBase58());
    console.log(`Created test USDC mint ${mint.toBase58()} (6 decimals, authority = faucet). Saved to .env.`);
  }
  console.log("\nDone. Restart the web app and the bot so they pick up the new .env values.");
}

main().catch((e: unknown) => {
  console.error(`faucet:setup failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
