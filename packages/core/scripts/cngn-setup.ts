// One-time setup for devnet "test cNGN" (naira circles on the website).
//
//   pnpm --filter @kolopot/core cngn:setup
//
// - Needs the faucet set up first (FAUCET_SECRET_KEY in .env, from `faucet:setup`).
// - Creates a NEW 6-decimal mint whose mint authority is the faucet key, so the same faucet
//   button sends test cNGN together with test USDC.
// - Writes NEXT_PUBLIC_TEST_CNGN_MINT into the repo-root .env (never prints any secret).
// - Refuses to run unless the RPC's genesis hash is devnet's. Run it once; it does nothing if
//   the mint is already in .env.
// This is NOT the real cNGN. On mainnet, circles would use the real cNGN mint instead.
import { createMint } from "@solana/spl-token";
import { Connection } from "@solana/web3.js";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEVNET_GENESIS_HASH, getConfig, parseSecretKey } from "../src/index";

const ENV_FILE = join(resolve(dirname(fileURLToPath(import.meta.url)), "../../.."), ".env");

function setEnvVar(key: string, value: string) {
  const text = readFileSync(ENV_FILE, "utf8");
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  writeFileSync(ENV_FILE, re.test(text) ? text.replace(re, line) : `${text.replace(/\n*$/, "\n")}${line}\n`, { mode: 0o600 });
}

async function main() {
  const cfg = getConfig();
  const connection = new Connection(cfg.solana.rpcUrl, "confirmed");
  if ((await connection.getGenesisHash()) !== DEVNET_GENESIS_HASH) throw new Error("SOLANA_RPC_URL is not a devnet RPC. Test cNGN is devnet only.");
  if (!cfg.faucet) throw new Error("Set up the faucet first: pnpm --filter @kolopot/core faucet:setup");
  if (cfg.solana.testCngnMint) {
    console.log(`Test cNGN mint already in .env: ${cfg.solana.testCngnMint.toBase58()}. Nothing to do.`);
    return;
  }
  const faucet = parseSecretKey(cfg.faucet.secretKey);
  const mint = await createMint(connection, faucet, faucet.publicKey, null, 6);
  setEnvVar("NEXT_PUBLIC_TEST_CNGN_MINT", mint.toBase58());
  console.log(`Created test cNGN mint ${mint.toBase58()} (6 decimals, authority = faucet key). Saved to .env.`);
  console.log("\nNext: add NEXT_PUBLIC_TEST_CNGN_MINT with this value in Vercel (Production), then redeploy.");
}

main().catch((e: unknown) => {
  console.error(`cngn:setup failed: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
