import { Keypair } from "@solana/web3.js";
import { createPrivateKey, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  createMemoryFaucetIpStore,
  FAUCET_CLAIMS_PER_IP,
  faucetProofMessage,
  hashIp,
  requestTestUsdcWeb,
  verifyFaucetProof,
} from "./faucet";

// Sign like a wallet's signMessage: raw ed25519 over the UTF-8 message.
function signAs(kp: Keypair, message: string): string {
  const pkcs8 = Buffer.concat([Buffer.from("302e020100300506032b657004220420", "hex"), Buffer.from(kp.secretKey.slice(0, 32))]);
  const key = createPrivateKey({ key: pkcs8, format: "der", type: "pkcs8" });
  return sign(null, Buffer.from(message), key).toString("base64");
}

describe("web faucet proof", () => {
  const kp = Keypair.generate();
  const wallet = kp.publicKey.toBase58();
  const now = new Date("2026-12-11T12:00:00Z");
  const issuedAt = now.toISOString();

  it("accepts a fresh signature from the wallet", () => {
    expect(verifyFaucetProof(wallet, { issuedAt, signature: signAs(kp, faucetProofMessage(wallet, issuedAt)) }, now)).toBe(true);
  });

  it("refuses another wallet's signature, a changed message, or an old one", () => {
    const other = Keypair.generate();
    expect(verifyFaucetProof(wallet, { issuedAt, signature: signAs(other, faucetProofMessage(wallet, issuedAt)) }, now)).toBe(false);
    expect(verifyFaucetProof(wallet, { issuedAt, signature: signAs(kp, "something else") }, now)).toBe(false);
    const late = new Date(now.getTime() + 10 * 60 * 1000);
    expect(verifyFaucetProof(wallet, { issuedAt, signature: signAs(kp, faucetProofMessage(wallet, issuedAt)) }, late)).toBe(false);
    expect(verifyFaucetProof(wallet, { issuedAt, signature: "bm9wZQ==" }, now)).toBe(false);
  });

  it("hashes IPs with a salt", () => {
    expect(hashIp("1.2.3.4", "a")).not.toBe(hashIp("1.2.3.4", "b"));
    expect(hashIp("1.2.3.4", "a")).not.toContain("1.2.3.4");
  });

  it("asks unlinked wallets for a proof, and refuses a bad one", async () => {
    const deps = { isLinked: async () => false, ipClaims: createMemoryFaucetIpStore(), ipSalt: "s" };
    expect((await requestTestUsdcWeb({ wallet, ip: "1.1.1.1" }, deps)).ok).toBe(false);
    expect(await requestTestUsdcWeb({ wallet, ip: "1.1.1.1" }, deps)).toMatchObject({ reason: "needs_proof" });
    expect(await requestTestUsdcWeb({ wallet, ip: "1.1.1.1", proof: { issuedAt: new Date().toISOString(), signature: "bm9wZQ==" } }, deps)).toMatchObject({
      reason: "bad_proof",
    });
  });

  it(`stops an IP after ${FAUCET_CLAIMS_PER_IP} claims`, async () => {
    const ipClaims = createMemoryFaucetIpStore();
    for (let slot = 0; slot < FAUCET_CLAIMS_PER_IP; slot++) await ipClaims.claim(hashIp(`9.9.9.9#${slot}`, "s"), 86400);
    const at = new Date().toISOString();
    const r = await requestTestUsdcWeb(
      { wallet, ip: "9.9.9.9", proof: { issuedAt: at, signature: signAs(kp, faucetProofMessage(wallet, at)) } },
      { isLinked: async () => false, ipClaims, ipSalt: "s" },
    );
    expect(r).toMatchObject({ ok: false, reason: "ip_cooldown" });
  });
});
