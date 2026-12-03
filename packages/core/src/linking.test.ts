import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { beforeEach, describe, expect, it } from "vitest";
import {
  LINK_NONCE_TTL_MS,
  createLinkNonce,
  createMemoryLinkStore,
  getLinkedWallet,
  linkMessage,
  verifyAndLink,
  type LinkStore,
} from "./linking";

const T0 = new Date("2026-12-05T12:00:00Z");
const at = (ms: number) => () => new Date(T0.getTime() + ms);
const ALICE = 111_222_333;
const BOB = 444_555_666;

/** What the browser does: wallet.signMessage(utf8 bytes) then bs58.encode. */
function sign(kp: Keypair, message: string): string {
  return bs58.encode(nacl.sign.detached(new TextEncoder().encode(message), kp.secretKey));
}

describe("wallet linking", () => {
  let store: LinkStore;
  let kp: Keypair;
  beforeEach(() => {
    store = createMemoryLinkStore();
    kp = Keypair.generate();
  });

  async function attempt(userId: number, signer = kp, nowMs = 60_000) {
    const { nonce } = await createLinkNonce(userId, { store, now: at(0) });
    const wallet = signer.publicKey.toBase58();
    return {
      nonce,
      result: await verifyAndLink({ nonce, wallet, signature: sign(signer, linkMessage(nonce)) }, { store, now: at(nowMs) }),
    };
  }

  it("creates unique nonces that expire after 10 minutes", async () => {
    const a = await createLinkNonce(ALICE, { store, now: at(0) });
    const b = await createLinkNonce(ALICE, { store, now: at(0) });
    expect(a.nonce).not.toBe(b.nonce);
    expect(a.nonce).toMatch(/^[1-9A-HJ-NP-Za-km-z]{16,32}$/);
    expect(a.expiresAt.getTime() - T0.getTime()).toBe(LINK_NONCE_TTL_MS);
  });

  it("builds a message with only the nonce in it", () => {
    expect(linkMessage("abc123")).toBe("Kolopot: link this wallet to Telegram. Nonce: abc123");
  });

  it("links a wallet when the signature is valid", async () => {
    const { result } = await attempt(ALICE);
    expect(result).toEqual({ ok: true, telegramUserId: ALICE, wallet: kp.publicKey.toBase58() });
    expect(await getLinkedWallet(ALICE, { store })).toBe(kp.publicKey.toBase58());
  });

  it("rejects a reused nonce", async () => {
    const { nonce, result } = await attempt(ALICE);
    expect(result.ok).toBe(true);
    const again = await verifyAndLink(
      { nonce, wallet: kp.publicKey.toBase58(), signature: sign(kp, linkMessage(nonce)) },
      { store, now: at(120_000) },
    );
    expect(again).toMatchObject({ ok: false, reason: "already_used" });
  });

  it("rejects an expired nonce and stores nothing", async () => {
    const { result } = await attempt(ALICE, kp, LINK_NONCE_TTL_MS);
    expect(result).toMatchObject({ ok: false, reason: "expired" });
    expect(result.ok || result.message).toMatch(/expired/);
    expect(await getLinkedWallet(ALICE, { store })).toBeNull();
  });

  it("accepts a nonce one second before it expires", async () => {
    const { result } = await attempt(ALICE, kp, LINK_NONCE_TTL_MS - 1_000);
    expect(result.ok).toBe(true);
  });

  it("rejects a nonce that was never issued", async () => {
    const nonce = bs58.encode(nacl.randomBytes(16));
    const r = await verifyAndLink(
      { nonce, wallet: kp.publicKey.toBase58(), signature: sign(kp, linkMessage(nonce)) },
      { store, now: at(0) },
    );
    expect(r).toMatchObject({ ok: false, reason: "unknown_nonce" });
  });

  it("rejects a signature from a different wallet, without burning the nonce", async () => {
    const { nonce } = await createLinkNonce(ALICE, { store, now: at(0) });
    const other = Keypair.generate();
    const r = await verifyAndLink(
      { nonce, wallet: kp.publicKey.toBase58(), signature: sign(other, linkMessage(nonce)) },
      { store, now: at(1_000) },
    );
    expect(r).toMatchObject({ ok: false, reason: "bad_signature" });
    // The real owner can still use the same link.
    const ok = await verifyAndLink(
      { nonce, wallet: kp.publicKey.toBase58(), signature: sign(kp, linkMessage(nonce)) },
      { store, now: at(2_000) },
    );
    expect(ok.ok).toBe(true);
  });

  it("rejects a signature over a different message (e.g. another nonce)", async () => {
    const { nonce } = await createLinkNonce(ALICE, { store, now: at(0) });
    const r = await verifyAndLink(
      { nonce, wallet: kp.publicKey.toBase58(), signature: sign(kp, linkMessage("someOtherNonce1234")) },
      { store, now: at(1_000) },
    );
    expect(r).toMatchObject({ ok: false, reason: "bad_signature" });
  });

  it("rejects malformed input with a plain message", async () => {
    const { nonce } = await createLinkNonce(ALICE, { store, now: at(0) });
    for (const bad of [
      { nonce, wallet: "not-a-wallet", signature: "x" },
      { nonce: "bad nonce!", wallet: kp.publicKey.toBase58(), signature: "x" },
    ]) {
      expect(await verifyAndLink(bad, { store, now: at(0) })).toMatchObject({ ok: false, reason: "invalid_input" });
    }
    const garbageSig = await verifyAndLink(
      { nonce, wallet: kp.publicKey.toBase58(), signature: "0OIl" },
      { store, now: at(0) },
    );
    expect(garbageSig).toMatchObject({ ok: false, reason: "bad_signature" });
  });

  it("refuses a wallet already linked to another Telegram user", async () => {
    expect((await attempt(ALICE)).result.ok).toBe(true);
    const { result } = await attempt(BOB);
    expect(result).toMatchObject({ ok: false, reason: "wallet_taken" });
    expect(await getLinkedWallet(BOB, { store })).toBeNull();
  });

  it("lets a user replace their wallet, or re-link the same one", async () => {
    expect((await attempt(ALICE)).result.ok).toBe(true);
    expect((await attempt(ALICE)).result.ok).toBe(true);
    const newKp = Keypair.generate();
    expect((await attempt(ALICE, newKp)).result.ok).toBe(true);
    expect(await getLinkedWallet(ALICE, { store })).toBe(newKp.publicKey.toBase58());
  });
});
