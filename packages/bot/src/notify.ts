// Group notifications the web app sends after it has checked a transaction on-chain.
// Each function re-reads the circle from the chain through core, so the message always
// matches the real state, never what a browser claimed.
import { Api } from "grammy";
import type { CircleView } from "@kolopot/core";
import { createSender, type Sender } from "./bot";
import type { BotConfig } from "./config";
import type { BotCore } from "./core";
import { webLinks } from "./links";
import * as M from "./messages";

export interface Notifier {
  /** A circle was just created and attached to its group. */
  notifyCircleCreated(input: { circle: string }): Promise<void>;
  /** A member joined (read from the MemberJoined event). */
  notifyMemberJoined(input: { circle: string; member: string; slot: number }): Promise<void>;
  /** A member's contribution confirmed. */
  notifyContribution(input: { circle: string; wallet: string }): Promise<void>;
  /** Everyone has paid this round: invite anyone to release the pot. */
  notifyRoundComplete(input: { circle: string }): Promise<void>;
  /** A payout confirmed. `paidRound` is 0-based; `amount` in base units, as read from the chain. */
  notifyPayout(input: { circle: string; paidRound: number; recipient: string; amount: bigint }): Promise<void>;
  /** Reminder for members who haven't paid yet. Sends nothing if nobody is missing. */
  notifyReminder(input: { circle: string }): Promise<void>;
}

export function createNotifier(core: BotCore, config: BotConfig, deps: { api?: Api; sender?: Sender } = {}): Notifier {
  const sender = deps.sender ?? createSender(deps.api ?? new Api(config.token), config.webUrl);
  const links = webLinks(config.webUrl, { botToken: config.token });

  /** The chat this circle belongs to and its current on-chain state. */
  async function load(address: string): Promise<{ chatId: number; name: string | null; circle: CircleView } | null> {
    // Circles not attached to a chat get no messages.
    const row = await core.getChatForCircle(address);
    if (!row) return null;
    const circle = await core.getCircle(address);
    if (!circle) return null;
    return { chatId: row.chatId, name: row.name, circle };
  }

  /** Pay page, Solana Pay link and the test-token flag for the QR-photo pay layout. */
  const payLinks = (c: CircleView) => ({
    payUrl: links.pay(c.address),
    solanaPayUrl: links.solanaPay(c.address),
    testToken: c.mint !== core.usdcMint(),
  });

  const names = (c: CircleView, extra: string[] = []) =>
    core.getUsernamesForWallets([...new Set([...c.members.map((m) => m.wallet), ...extra])]);

  return {
    async notifyCircleCreated({ circle }) {
      const x = await load(circle);
      if (!x) return;
      const rate = await core.getNgnRate();
      await sender.send(x.chatId, M.circleCreatedNotice({ name: x.name, circle: x.circle, rate, testToken: x.circle.mint !== core.usdcMint() }));
    },
    async notifyMemberJoined({ circle, member, slot }) {
      const x = await load(circle);
      if (!x) return;
      const [n, rate] = await Promise.all([names(x.circle, [member]), core.getNgnRate()]);
      await sender.send(
        x.chatId,
        M.memberJoinedNotice({ name: x.name, circle: x.circle, member, slot, names: n, rate, ...payLinks(x.circle) }),
      );
    },
    async notifyContribution({ circle, wallet }) {
      const x = await load(circle);
      if (!x) return;
      await sender.send(x.chatId, M.contributionNotice({ name: x.name, circle: x.circle, payer: wallet, names: await names(x.circle) }));
    },
    async notifyRoundComplete({ circle }) {
      const x = await load(circle);
      if (!x || !x.circle.roundComplete) return;
      const [n, rate] = await Promise.all([names(x.circle), core.getNgnRate()]);
      await sender.send(
        x.chatId,
        M.roundCompleteNotice({ name: x.name, circle: x.circle, names: n, rate, releaseUrl: links.pay(circle) }),
      );
    },
    async notifyPayout({ circle, paidRound, recipient, amount }) {
      const x = await load(circle);
      if (!x) return;
      const [n, rate] = await Promise.all([names(x.circle, [recipient]), core.getNgnRate()]);
      await sender.send(
        x.chatId,
        M.payoutNotice({
          name: x.name,
          circle: x.circle,
          paidRound,
          recipient,
          amount,
          names: n,
          rate,
          dashboardUrl: links.dashboard(circle),
        }),
      );
    },
    async notifyReminder({ circle }) {
      const x = await load(circle);
      if (!x || x.circle.status !== "active" || x.circle.waitingOn.length === 0) return;
      const [n, rate] = await Promise.all([names(x.circle), core.getNgnRate()]);
      await sender.send(x.chatId, M.reminderNotice({ name: x.name, circle: x.circle, names: n, rate, ...payLinks(x.circle) }));
    },
  };
}
