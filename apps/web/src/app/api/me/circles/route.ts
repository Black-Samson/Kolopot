// Circles a wallet created or joined. Public information (it's all on-chain); membership and
// admin are read from the chain, the database only supplies names and the candidate list.
import { findCirclesForWalletAnyRole } from "@kolopot/core";
import { Base58Key, fail, json, serverError } from "@/lib/server/http";

export async function GET(req: Request): Promise<Response> {
  const wallet = new URL(req.url).searchParams.get("wallet") ?? "";
  if (!Base58Key.safeParse(wallet).success) return fail(400, "That doesn't look like a Solana wallet address.");
  try {
    const rows = await findCirclesForWalletAnyRole(wallet);
    const order = { active: 0, open: 1, completed: 2 } as const;
    rows.sort((a, b) => order[a.circle.status] - order[b.circle.status]);
    return json({
      ok: true,
      circles: rows.map((r) => {
        const me = r.circle.members.find((m) => m.wallet === wallet);
        return {
          address: r.circle.address,
          name: r.name,
          status: r.circle.status,
          isAdmin: r.role.admin,
          isMember: r.role.member,
          hasChat: r.hasChat,
          membersCount: r.circle.members.length,
          maxMembers: r.circle.maxMembers,
          currentRound: r.circle.currentRound,
          totalRounds: r.circle.totalRounds,
          waitingCount: r.circle.waitingOn.length,
          roundComplete: r.circle.roundComplete,
          mySlot: me?.slot ?? null,
          iPaid: me?.paid ?? false,
          myTurnNext: me?.isNextRecipient ?? false,
          potSize: r.circle.potSize,
          mint: r.circle.mint,
        };
      }),
    });
  } catch (e) {
    return serverError("GET /api/me/circles", e);
  }
}
