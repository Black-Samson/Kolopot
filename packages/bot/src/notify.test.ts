import { describe, expect, it } from "vitest";
import type { ChatCircle, CircleView } from "@kolopot/core";
import type { BotCore } from "./core";
import type { Message } from "./messages";
import { createNotifier } from "./notify";
import { activeCircle, CIRCLE, RATE, USDC, W } from "./test/fixtures";

const GROUP = -100777;

function setup(circle: CircleView, row: ChatCircle | null = { circle: CIRCLE, chatId: GROUP, name: "Friends", createdBy: 1, createdAt: new Date() }) {
  const sent: Array<{ chatId: number; message: Message }> = [];
  const core = {
    getCircle: async () => circle,
    getChatForCircle: async () => row,
    getUsernamesForWallets: async () => new Map([[W.chi, "chi"]]),
    getNgnRate: async () => RATE,
    usdcMint: () => USDC,
  } as unknown as BotCore;
  const notifier = createNotifier(core, { token: "unused", webUrl: "https://k.example" }, {
    sender: { send: async (chatId, message) => void sent.push({ chatId, message }) },
  });
  return { notifier, sent };
}

describe("notifier", () => {
  it("announces a new circle and tells people to /join", async () => {
    const t = setup(activeCircle({ status: "open", members: [], seatsLeft: 3, waitingOn: [], nextRecipient: null }));
    await t.notifier.notifyCircleCreated({ circle: CIRCLE });
    expect(t.sent[0]?.chatId).toBe(GROUP);
    expect(t.sent[0]?.message.text).toContain("<b>Friends</b> is ready!");
    expect(t.sent[0]?.message.text).toContain("Send /join");
  });

  it("announces a join, and the start of round 1 when the circle fills", async () => {
    const open = setup(activeCircle({ status: "open", seatsLeft: 2, waitingOn: [], nextRecipient: null }));
    await open.notifier.notifyMemberJoined({ circle: CIRCLE, member: W.chi, slot: 0 });
    expect(open.sent[0]?.message.text).toContain("@chi took seat 1 of 3");
    expect(open.sent[0]?.message.text).toContain("2 seats left");

    const full = setup(activeCircle({ currentRound: 0, nextRecipient: W.ada }));
    await full.notifier.notifyMemberJoined({ circle: CIRCLE, member: W.chi, slot: 2 });
    expect(full.sent[0]?.message.text).toContain("round 1 of 3 has started");
    expect(full.sent[0]?.message.buttons.map((b) => b.text)).toEqual(["Pay my share", "Open in Phantom"]);
    expect(full.sent[0]?.message.buttons[0]?.url).toBe(`https://k.example/c/${CIRCLE}/pay`);
    // Sent as the QR photo with this text as its caption.
    expect(full.sent[0]?.message.qr).toBe(`solana:https://k.example/api/pay/${CIRCLE}`);
  });

  it("posts a contribution to the circle's group", async () => {
    const t = setup(activeCircle());
    await t.notifier.notifyContribution({ circle: CIRCLE, wallet: W.bayo });
    expect(t.sent[0]?.chatId).toBe(GROUP);
    expect(t.sent[0]?.message.text).toContain("Still waiting on: @chi");
  });

  it("only announces round complete when the chain says everyone paid", async () => {
    const notYet = setup(activeCircle());
    await notYet.notifier.notifyRoundComplete({ circle: CIRCLE });
    expect(notYet.sent).toHaveLength(0);

    const done = setup(activeCircle({ waitingOn: [], roundComplete: true }));
    await done.notifier.notifyRoundComplete({ circle: CIRCLE });
    expect(done.sent[0]?.message.buttons[0]).toEqual({ text: "Release the pot", url: `https://k.example/c/${CIRCLE}/pay` });
  });

  it("announces a payout", async () => {
    const t = setup(activeCircle({ currentRound: 2, nextRecipient: W.chi }));
    await t.notifier.notifyPayout({ circle: CIRCLE, paidRound: 1, recipient: W.bayo, amount: 30_000_000n });
    expect(t.sent[0]?.message.text).toContain("Round 2 is done");
  });

  it("marks test circles in the pay caption", async () => {
    const t = setup(activeCircle({ mint: "TestMint1111111111111111111111111111111111" }));
    await t.notifier.notifyReminder({ circle: CIRCLE });
    expect(t.sent[0]?.message.text).toContain("Test circle");
  });

  it("skips reminders when nobody is missing, and circles with no group", async () => {
    const none = setup(activeCircle({ waitingOn: [], roundComplete: true }));
    await none.notifier.notifyReminder({ circle: CIRCLE });
    expect(none.sent).toHaveLength(0);

    const orphan = setup(activeCircle(), null);
    await orphan.notifier.notifyReminder({ circle: CIRCLE });
    expect(orphan.sent).toHaveLength(0);

    const due = setup(activeCircle());
    await due.notifier.notifyReminder({ circle: CIRCLE });
    expect(due.sent[0]?.message.text).toContain("still waiting on @chi");
    expect(due.sent[0]?.message.qr).toBe(`solana:https://k.example/api/pay/${CIRCLE}`);
    expect(due.sent[0]?.message.text).toContain(`<code>solana:https://k.example/api/pay/${CIRCLE}</code>`);
  });
});
