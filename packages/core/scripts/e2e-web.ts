// End-to-end check of the website-only flow against a running Kolopot web app (devnet).
//
//   pnpm --filter @kolopot/core e2e:web -- https://your-app.vercel.app      (or http://localhost:3000)
//
// Uses your Solana CLI wallet (~/.config/solana/id.json or SOLANA_KEYPAIR) as the organiser and
// two NEW throwaway member wallets. Funds them with a little devnet SOL from the CLI wallet and
// mints them test USDC with the faucet key from .env (devnet only; refuses otherwise).
// Steps: web create (private, with a goal) → confirm → 2 joins → names hidden → unlock → names
// shown → both pay → release the pot → My circles → web faucet with a signed proof.
// Prints each step; exits non-zero on the first failure. Never prints secrets.
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { Connection, Keypair, LAMPORTS_PER_SOL, sendAndConfirmTransaction, SystemProgram, Transaction } from "@solana/web3.js";
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DEVNET_GENESIS_HASH, getConfig, parseSecretKey } from "../src/index";

const BASE = (process.argv.find((a) => /^https?:\/\//.test(a)) ?? "http://localhost:3000").replace(/\/+$/, "");
const cfg = getConfig();
const connection = new Connection(cfg.solana.rpcUrl, "confirmed");

function step(name: string) {
  console.log(`\n▶ ${name}`);
}
function ok(msg: string) {
  console.log(`  ✓ ${msg}`);
}
function must(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function call<T = Record<string, unknown>>(path: string, body?: unknown, cookie?: string): Promise<{ status: number; data: T; setCookie: string | null }> {
  const res = await fetch(`${BASE}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: (await res.json()) as T, setCookie: res.headers.get("set-cookie") };
}

/** Sign a server-built transaction like a wallet would, send it, wait for confirmation. */
async function signAndSend(b64: string, signer: Keypair): Promise<string> {
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  tx.partialSign(signer);
  const sig = await connection.sendRawTransaction(tx.serialize());
  const latest = await connection.getLatestBlockhash();
  await connection.confirmTransaction({ signature: sig, ...latest }, "confirmed");
  return sig;
}

/** Wallet signMessage: raw ed25519 over UTF-8, base64. */
function signMessage(kp: Keypair, message: string): string {
  const pkcs8 = Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), Buffer.from(kp.secretKey.slice(0, 32))]);
  return sign(null, Buffer.from(message), createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" })).toString("base64");
}

async function build(kind: string, account: Keypair, circle: string) {
  const r = await call<{ ok: boolean; transaction: string; message?: string }>("/api/tx/build", { kind, account: account.publicKey.toBase58(), circle });
  must(r.data.ok, `${kind} build refused: ${r.data.message}`);
  const sig = await signAndSend(r.data.transaction, account);
  await call("/api/tx/confirmed", { signature: sig });
  return sig;
}

async function main() {
  console.log(`Kolopot web e2e against ${BASE}`);
  must((await connection.getGenesisHash()) === DEVNET_GENESIS_HASH, "Not a devnet RPC: refusing.");
  must(cfg.faucet && cfg.solana.testUsdcMint, "Needs FAUCET_SECRET_KEY and NEXT_PUBLIC_TEST_USDC_MINT in .env.");
  const admin = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(readFileSync(process.env.SOLANA_KEYPAIR ?? join(homedir(), ".config/solana/id.json"), "utf8")) as number[]),
  );
  const faucet = parseSecretKey(cfg.faucet.secretKey);
  const mint = cfg.solana.testUsdcMint;
  const a = Keypair.generate();
  const b = Keypair.generate();

  step("Fund two new member wallets (0.03 SOL + 10 test USDC each)");
  const fund = new Transaction();
  for (const m of [a, b]) fund.add(SystemProgram.transfer({ fromPubkey: admin.publicKey, toPubkey: m.publicKey, lamports: 0.03 * LAMPORTS_PER_SOL }));
  await sendAndConfirmTransaction(connection, fund, [admin]);
  const mintTx = new Transaction();
  for (const m of [a, b]) {
    const ata = getAssociatedTokenAddressSync(mint, m.publicKey);
    mintTx.add(
      createAssociatedTokenAccountIdempotentInstruction(faucet.publicKey, ata, m.publicKey, mint),
      createMintToInstruction(mint, ata, faucet.publicKey, 10_000_000n),
    );
  }
  await sendAndConfirmTransaction(connection, mintTx, [faucet]);
  ok(`members ${a.publicKey.toBase58().slice(0, 6)}… and ${b.publicKey.toBase58().slice(0, 6)}…`);

  step("Create a private circle on the web (2 members, 1 USDC weekly, goal: Rent)");
  const target = new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10);
  const built = await call<{ ok: boolean; transaction: string; ticket: string; circle: string; message?: string }>("/api/web/circles/build", {
    account: admin.publicKey.toBase58(),
    settings: { name: "E2E web circle", amount: "1000000", members: 2, periodSeconds: 7 * 86400 },
    goal: { label: "Shop rent", category: "rent", targetDate: target },
    isPrivate: true,
  });
  must(built.data.ok, `build refused: ${built.data.message}`);
  const createSig = await signAndSend(built.data.transaction, admin);
  const confirmed = await call<{ ok: boolean; circle: string; inviteUrl: string; message?: string }>("/api/web/circles/confirm", {
    signature: createSig,
    ticket: built.data.ticket,
  });
  must(confirmed.data.ok, `confirm failed: ${confirmed.data.message}`);
  const circle = confirmed.data.circle;
  ok(`circle ${circle}`);
  ok(`invite ${confirmed.data.inviteUrl}`);

  step("Replaying the signature with a forged ticket is refused");
  const forged = await call<{ ok: boolean }>("/api/web/circles/confirm", { signature: createSig, ticket: `${built.data.ticket.split(".")[0]}.AAAA` });
  must(!forged.data.ok, "forged ticket was accepted");
  ok(`refused (${forged.status})`);

  step("Two members take seats from the invite link");
  await build("join", a, circle);
  await build("join", b, circle);
  const afterJoin = await call<{ circle: { status: string; members: { wallet: string }[] }; name: string; goal: unknown; redacted: boolean }>(`/api/circles/${circle}`);
  must(afterJoin.data.circle.status === "active", `expected active, got ${afterJoin.data.circle.status}`);
  ok("full: round 1 started");
  must(afterJoin.data.name === "E2E web circle" && afterJoin.data.goal, "name/goal missing");
  ok("name and goal saved");

  step("Private: an outsider sees Member 1, 2, not wallets");
  must(afterJoin.data.redacted, "expected redacted");
  const shown = afterJoin.data.circle.members.map((m) => m.wallet);
  must(shown.join() === "Member 1,Member 2", `outsider saw ${shown.join()}`);
  must(!JSON.stringify(afterJoin.data).includes(a.publicKey.toBase58()), "member wallet leaked in the API");
  ok(shown.join(", "));

  step("A member unlocks details with a signed message");
  const issuedAt = new Date().toISOString();
  const msg = `Kolopot: show member details\nCircle: ${circle}\nWallet: ${a.publicKey.toBase58()}\nTime: ${issuedAt}\nThis only proves the wallet is yours. It costs nothing.`;
  const unlock = await call<{ ok: boolean; message?: string }>(`/api/circles/${circle}/unlock`, {
    wallet: a.publicKey.toBase58(),
    issuedAt,
    signature: signMessage(a, msg),
  });
  must(unlock.data.ok && unlock.setCookie, `unlock failed: ${unlock.data.message}`);
  const cookie = unlock.setCookie.split(";")[0]!;
  const insider = await call<{ redacted: boolean; circle: { members: { wallet: string }[] } }>(`/api/circles/${circle}`, undefined, cookie);
  must(!insider.data.redacted && insider.data.circle.members[0]!.wallet === a.publicKey.toBase58(), "member still sees hidden names");
  ok("member sees real wallets");
  const outsiderUnlock = Keypair.generate();
  const bad = await call<{ ok: boolean }>(`/api/circles/${circle}/unlock`, {
    wallet: outsiderUnlock.publicKey.toBase58(),
    issuedAt,
    signature: signMessage(outsiderUnlock, msg.replace(a.publicKey.toBase58(), outsiderUnlock.publicKey.toBase58())),
  });
  must(!bad.data.ok, "a non-member unlocked");
  ok(`non-member refused (${bad.status})`);

  step("Both members pay round 1, then the organiser releases the pot");
  await build("contribute", a, circle);
  await build("contribute", b, circle);
  await build("payout", admin, circle);
  const round2 = await call<{ circle: { currentRound: number; status: string } }>(`/api/circles/${circle}`);
  must(round2.data.circle.currentRound === 1, `expected round 2, got index ${round2.data.circle.currentRound}`);
  ok("pot paid to member 1; round 2 started");

  step("My circles lists it for the member and the organiser");
  for (const [who, kp] of [["member", a], ["organiser", admin]] as const) {
    const mine = await call<{ circles: { address: string }[] }>(`/api/me/circles?wallet=${kp.publicKey.toBase58()}`);
    must(mine.data.circles.some((c) => c.address === circle), `${who} doesn't see the circle`);
    ok(`${who}: listed`);
  }

  step("Web faucet for a wallet not linked to Telegram");
  const c = Keypair.generate();
  const first = await call<{ ok: boolean; reason?: string; issuedAt?: string; proofMessage?: string }>("/api/faucet", { wallet: c.publicKey.toBase58() });
  must(!first.data.ok && first.data.reason === "needs_proof" && first.data.proofMessage, `expected needs_proof, got ${JSON.stringify(first.data)}`);
  ok("asks for a signed proof");
  const claim = await call<{ ok: boolean; message?: string; solTopUp?: boolean }>("/api/faucet", {
    wallet: c.publicKey.toBase58(),
    proof: { issuedAt: first.data.issuedAt, signature: signMessage(c, first.data.proofMessage) },
  });
  must(claim.data.ok, `faucet failed: ${claim.data.message}`);
  ok(`sent test money${claim.data.solTopUp ? " + devnet SOL" : ""}`);
  const again = await call<{ ok: boolean; reason?: string }>("/api/faucet", {
    wallet: c.publicKey.toBase58(),
    proof: { issuedAt: new Date().toISOString(), signature: signMessage(c, first.data.proofMessage.replace(first.data.issuedAt!, new Date().toISOString())) },
  });
  must(!again.data.ok, "second claim within 24 h was accepted");
  ok(`second claim refused (${again.data.reason})`);

  console.log(`\nAll good. Circle: ${BASE}/c/${circle}`);
}

main().catch((e: unknown) => {
  console.error(`\n✗ ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
