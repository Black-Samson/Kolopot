import * as anchor from "@anchor-lang/core";
import { BN, Program } from "@anchor-lang/core";
import {
  Keypair,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccount,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  mintTo,
  transfer,
} from "@solana/spl-token";
import { assert } from "chai";
import { Kolopot } from "../target/types/kolopot";

const DECIMALS = 6;
const usdc = (n: number) => BigInt(n) * 10n ** BigInt(DECIMALS);
const CONTRIBUTION = usdc(10);
const PERIOD_SECONDS = 7 * 24 * 60 * 60;
const STARTING_BALANCE = usdc(100);

describe("kolopot", () => {
  // One commitment level ("confirmed") for every send, simulation and read.
  // Mixing levels on the local validator gives stale reads ("Blockhash not found",
  // a payout that doesn't yet see the last contribution, etc.).
  const envProvider = anchor.AnchorProvider.env();
  const provider = new anchor.AnchorProvider(
    new anchor.web3.Connection(envProvider.connection.rpcEndpoint, "confirmed"),
    envProvider.wallet,
    { commitment: "confirmed", preflightCommitment: "confirmed" }
  );
  anchor.setProvider(provider);
  const program = anchor.workspace.kolopot as Program<Kolopot>;
  const connection = provider.connection;
  const admin = provider.wallet as anchor.Wallet;
  const payer = admin.payer;

  // Fake USDC: 6 decimals, minted by the test wallet.
  let mint: PublicKey;
  // A second mint, used to prove payout rejects a token account of the wrong mint.
  let otherMint: PublicKey;
  const members = [Keypair.generate(), Keypair.generate(), Keypair.generate()];
  const outsider = Keypair.generate();

  let nextCircleId = 1;

  // ---------- helpers ----------

  const ata = (owner: PublicKey, m: PublicKey = mint) =>
    getAssociatedTokenAddressSync(m, owner, true);

  const balance = async (tokenAccount: PublicKey) =>
    (await getAccount(connection, tokenAccount)).amount;

  function circlePda(circleId: number, adminKey: PublicKey = admin.publicKey) {
    return PublicKey.findProgramAddressSync(
      [
        Buffer.from("circle"),
        adminKey.toBuffer(),
        new BN(circleId).toArrayLike(Buffer, "le", 8),
      ],
      program.programId
    )[0];
  }

  /** Assert that `promise` fails with the named Anchor/program error. */
  async function expectError(promise: Promise<unknown>, code: string) {
    try {
      await promise;
    } catch (e: any) {
      const got =
        e?.error?.errorCode?.code ??
        `${e}\n${(e?.logs ?? e?.transactionLogs ?? []).join("\n")}`;
      assert.include(got, code, `expected ${code}, got: ${got}`);
      return;
    }
    assert.fail(`expected ${code}, but the transaction succeeded`);
  }

  async function createCircle(maxMembers = 3, contribution = CONTRIBUTION) {
    const circleId = nextCircleId++;
    const circle = circlePda(circleId);
    await program.methods
      .createCircle(
        new BN(circleId),
        new BN(contribution.toString()),
        maxMembers,
        new BN(PERIOD_SECONDS)
      )
      .accountsPartial({
        admin: admin.publicKey,
        circle,
        mint,
        vault: ata(circle),
      })
      .rpc();
    return { circleId, circle, vault: ata(circle) };
  }

  const join = (circle: PublicKey, who: Keypair) =>
    program.methods
      .joinCircle()
      .accountsPartial({ member: who.publicKey, circle })
      .signers([who])
      .rpc();

  const contribute = (
    circle: PublicKey,
    who: Keypair,
    from: PublicKey = ata(who.publicKey)
  ) =>
    program.methods
      .contribute()
      .accountsPartial({
        member: who.publicKey,
        circle,
        mint,
        memberTokenAccount: from,
        vault: ata(circle),
      })
      .signers([who])
      .rpc();

  const payout = (circle: PublicKey, recipientTokenAccount: PublicKey) =>
    program.methods
      .payout()
      .accountsPartial({
        circle,
        mint,
        vault: ata(circle),
        recipientTokenAccount,
      })
      .rpc();

  const closeCircle = (circle: PublicKey, signer?: Keypair) => {
    const adminKey = signer?.publicKey ?? admin.publicKey;
    const builder = program.methods.closeCircle().accountsPartial({
      admin: adminKey,
      circle,
      mint,
      vault: ata(circle),
      adminTokenAccount: ata(adminKey),
    });
    return signer ? builder.signers([signer]).rpc() : builder.rpc();
  };

  /** Create a 3-member circle and have all three members join (status Active). */
  async function activeCircle() {
    const c = await createCircle();
    for (const m of members) await join(c.circle, m);
    return c;
  }

  // ---------- setup ----------

  before(async () => {
    mint = await createMint(connection, payer, admin.publicKey, null, DECIMALS);
    otherMint = await createMint(connection, payer, admin.publicKey, null, DECIMALS);

    // Fund members + outsider with SOL for fees, and 100 fake USDC each.
    const fund = new Transaction();
    for (const kp of [...members, outsider]) {
      fund.add(
        SystemProgram.transfer({
          fromPubkey: admin.publicKey,
          toPubkey: kp.publicKey,
          lamports: LAMPORTS_PER_SOL,
        })
      );
    }
    await provider.sendAndConfirm(fund);

    for (const kp of [...members, outsider]) {
      const account = await createAssociatedTokenAccount(
        connection,
        payer,
        mint,
        kp.publicKey
      );
      await mintTo(connection, payer, mint, account, payer, STARTING_BALANCE);
    }
    // Admin needs a token account of the mint to receive swept stray tokens.
    await createAssociatedTokenAccount(connection, payer, mint, admin.publicKey);
    await mintTo(connection, payer, mint, ata(admin.publicKey), payer, usdc(10));
  });

  // ---------- 1 + 6: happy path with exact balances ----------

  describe("happy path: 3 members, 10 USDC, full rotation", () => {
    let circle: PublicKey;
    let vault: PublicKey;

    it("creates the circle with an empty vault, status Open", async () => {
      ({ circle, vault } = await createCircle());
      const state = await program.account.circle.fetch(circle);
      assert.deepEqual(state.status, { open: {} });
      assert.isTrue(state.admin.equals(admin.publicKey));
      assert.isTrue(state.mint.equals(mint));
      assert.equal(state.contributionAmount.toString(), CONTRIBUTION.toString());
      assert.equal(state.maxMembers, 3);
      assert.lengthOf(state.members, 0, "admin does not auto-join");
      assert.equal(await balance(vault), 0n);
      const vaultAccount = await getAccount(connection, vault);
      assert.isTrue(vaultAccount.owner.equals(circle), "vault owned by circle PDA");
    });

    it("all 3 join in order; the circle becomes Active on the 3rd", async () => {
      await join(circle, members[0]);
      await join(circle, members[1]);
      let state = await program.account.circle.fetch(circle);
      assert.deepEqual(state.status, { open: {} });
      assert.equal(state.roundStartTs.toNumber(), 0);

      await join(circle, members[2]);
      state = await program.account.circle.fetch(circle);
      assert.deepEqual(state.status, { active: {} });
      assert.isAbove(state.roundStartTs.toNumber(), 0);
      assert.deepEqual(
        state.members.map((m) => m.toBase58()),
        members.map((m) => m.publicKey.toBase58())
      );
    });

    for (let round = 0; round < 3; round++) {
      it(`round ${round}: everyone pays, members[${round}] receives exactly 30 USDC`, async () => {
        const before = await Promise.all(
          members.map((m) => balance(ata(m.publicKey)))
        );

        for (let i = 0; i < members.length; i++) {
          await contribute(circle, members[i]);
          assert.equal(await balance(vault), CONTRIBUTION * BigInt(i + 1));
          const state = await program.account.circle.fetch(circle);
          assert.equal(state.paidMask, (1 << (i + 1)) - 1);
        }

        const sig = await payout(circle, ata(members[round].publicKey));

        // Exact balances after payout.
        assert.equal(await balance(vault), 0n, "vault emptied");
        for (let i = 0; i < members.length; i++) {
          const expected =
            before[i] - CONTRIBUTION + (i === round ? CONTRIBUTION * 3n : 0n);
          assert.equal(
            await balance(ata(members[i].publicKey)),
            expected,
            `member ${i} balance after round ${round}`
          );
        }

        const state = await program.account.circle.fetch(circle);
        assert.equal(state.currentRound, round + 1);
        assert.equal(state.paidMask, 0);

        // PaidOut event names the right recipient and amount.
        const tx = await connection.getTransaction(sig, {
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0,
        });
        const parser = new anchor.EventParser(program.programId, program.coder);
        const events = [...parser.parseLogs(tx!.meta!.logMessages!)];
        const paid = events.find((e) => e.name.toLowerCase() === "paidout");
        assert.exists(paid, "PaidOut event emitted");
        assert.isTrue(paid!.data.recipient.equals(members[round].publicKey));
        assert.equal(paid!.data.amount.toString(), (CONTRIBUTION * 3n).toString());
        if (round === 2) {
          assert.exists(events.find((e) => e.name.toLowerCase() === "circlecompleted"));
        }
      });
    }

    it("ends Completed with every member back at their starting balance", async () => {
      const state = await program.account.circle.fetch(circle);
      assert.deepEqual(state.status, { completed: {} });
      for (const m of members) {
        assert.equal(await balance(ata(m.publicKey)), STARTING_BALANCE);
      }
    });

    it("close_circle closes the circle and the vault", async () => {
      await closeCircle(circle);
      assert.isNull(await connection.getAccountInfo(circle));
      assert.isNull(await connection.getAccountInfo(vault));
    });
  });

  // ---------- 2: join_circle failures ----------

  describe("join_circle", () => {
    it("fails when the circle is full", async () => {
      const { circle } = await activeCircle();
      await expectError(join(circle, outsider), "CircleFull");
    });

    it("fails when already a member", async () => {
      const { circle } = await createCircle();
      await join(circle, members[0]);
      await expectError(join(circle, members[0]), "AlreadyMember");
    });

    it("fails when the circle is not Open (Active)", async () => {
      // A circle only leaves Open by filling up, so the more specific
      // CircleFull is reported; either way the join is refused.
      const { circle } = await activeCircle();
      const state = await program.account.circle.fetch(circle);
      assert.deepEqual(state.status, { active: {} });
      await expectError(join(circle, outsider), "CircleFull");
    });
  });

  // ---------- 3: contribute failures ----------

  describe("contribute", () => {
    it("fails for a non-member", async () => {
      const { circle } = await activeCircle();
      await expectError(contribute(circle, outsider), "NotMember");
    });

    it("fails on a second payment in the same round", async () => {
      const { circle, vault } = await activeCircle();
      await contribute(circle, members[0]);
      await expectError(contribute(circle, members[0]), "AlreadyPaidThisRound");
      assert.equal(await balance(vault), CONTRIBUTION, "only charged once");
    });

    it("fails before the circle is Active", async () => {
      const { circle } = await createCircle();
      await join(circle, members[0]);
      await expectError(contribute(circle, members[0]), "CircleNotActive");
    });
  });

  // ---------- 4: payout failures ----------

  describe("payout", () => {
    it("fails when not everyone has paid", async () => {
      const { circle } = await activeCircle();
      await contribute(circle, members[0]);
      await contribute(circle, members[1]);
      await expectError(
        payout(circle, ata(members[0].publicKey)),
        "RoundNotComplete"
      );
    });

    describe("with a complete round", () => {
      let circle: PublicKey;
      let vault: PublicKey;

      before(async () => {
        ({ circle, vault } = await activeCircle());
        for (const m of members) await contribute(circle, m);
      });

      it("fails when the recipient account belongs to another member", async () => {
        await expectError(
          payout(circle, ata(members[1].publicKey)),
          "WrongRecipient"
        );
      });

      it("fails when the recipient account is the right owner but the wrong mint", async () => {
        const wrongMintAccount = await createAssociatedTokenAccount(
          connection,
          payer,
          otherMint,
          members[0].publicKey
        );
        await expectError(payout(circle, wrongMintAccount), "WrongRecipient");
      });

      it("still pays the right member afterwards", async () => {
        const before = await balance(ata(members[0].publicKey));
        await payout(circle, ata(members[0].publicKey));
        assert.equal(
          await balance(ata(members[0].publicKey)),
          before + CONTRIBUTION * 3n
        );
        assert.equal(await balance(vault), 0n);
      });
    });
  });

  // ---------- 5: close_circle ----------

  describe("close_circle", () => {
    it("fails while the circle is Active", async () => {
      const { circle } = await activeCircle();
      await expectError(closeCircle(circle), "CircleNotClosable");
    });

    it("fails for anyone but the admin", async () => {
      const { circle } = await createCircle();
      await expectError(closeCircle(circle, outsider), "ConstraintHasOne");
    });

    it("closes an Open circle even after some members joined", async () => {
      const { circle, vault } = await createCircle();
      await join(circle, members[0]);
      await join(circle, members[1]);
      await closeCircle(circle);
      assert.isNull(await connection.getAccountInfo(circle));
      assert.isNull(await connection.getAccountInfo(vault));
    });

    it("sweeps stray tokens in the vault to the admin before closing", async () => {
      const { circle, vault } = await createCircle();
      const stray = usdc(3);
      await transfer(
        connection,
        payer,
        ata(outsider.publicKey),
        vault,
        outsider,
        stray
      );
      const adminBefore = await balance(ata(admin.publicKey));
      await closeCircle(circle);
      assert.equal(await balance(ata(admin.publicKey)), adminBefore + stray);
      assert.isNull(await connection.getAccountInfo(vault));
    });
  });

  // ---------- create_circle validation ----------

  describe("create_circle", () => {
    it("rejects fewer than 2 or more than 20 members", async () => {
      await expectError(createCircle(1), "InvalidMemberCount");
      await expectError(createCircle(21), "InvalidMemberCount");
    });

    it("rejects a zero contribution", async () => {
      await expectError(createCircle(3, 0n), "InvalidAmount");
    });

    it("accepts a 20-member circle (account sized for max members)", async () => {
      const { circle } = await createCircle(20);
      const state = await program.account.circle.fetch(circle);
      assert.equal(state.maxMembers, 20);
    });
  });
});
