import { describe, expect, it } from "vitest";
import {
  attachCircleToChat,
  getChatForCircle,
  createMemoryChatStore,
  getCircleForChat,
  getUsernamesForWallets,
  rememberUsername,
} from "./chats";

const CIRCLE_A = "G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt";
const CIRCLE_B = "GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz";
const WALLET = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

describe("chat ↔ circle mapping", () => {
  it("returns null for a chat with no circle", async () => {
    const store = createMemoryChatStore();
    expect(await getCircleForChat(-100123, { store })).toBeNull();
  });

  it("returns the most recently attached circle for the chat", async () => {
    const store = createMemoryChatStore();
    await attachCircleToChat({ circle: CIRCLE_A, chatId: -100123, name: "Old", createdBy: 7 }, { store, now: () => new Date(1000) });
    await attachCircleToChat({ circle: CIRCLE_B, chatId: -100123, name: "New", createdBy: 7 }, { store, now: () => new Date(2000) });
    await attachCircleToChat({ circle: CIRCLE_A, chatId: -100999, name: "Other chat", createdBy: 7 }, { store, now: () => new Date(3000) });
    const row = await getCircleForChat(-100123, { store });
    expect(row?.circle).toBe(CIRCLE_B);
    expect(row?.name).toBe("New");
    expect((await getChatForCircle(CIRCLE_A, { store }))?.chatId).toBe(-100999);
    expect(await getChatForCircle("11111111111111111111111111111111", { store })).toBeNull();
  });

  it("rejects a bad circle address", async () => {
    const store = createMemoryChatStore();
    await expect(attachCircleToChat({ circle: "not-a-key", chatId: -1, name: null, createdBy: null }, { store })).rejects.toThrow();
  });
});

describe("usernames", () => {
  it("only updates users who already linked a wallet", async () => {
    const store = createMemoryChatStore({ users: [{ userId: 7, wallet: WALLET, username: null }] });
    await rememberUsername(7, "ada", { store });
    await rememberUsername(8, "stranger", { store });
    const names = await getUsernamesForWallets([WALLET, CIRCLE_A], { store });
    expect([...names.entries()]).toEqual([[WALLET, "ada"]]);
  });
});

describe("detachChatCircle", () => {
  it("removes the chat's current circle and falls back to none", async () => {
    const { attachCircleToChat, createMemoryChatStore, detachChatCircle, getCircleForChat } = await import("./chats");
    const store = createMemoryChatStore();
    const C = "G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt";
    await attachCircleToChat({ circle: C, chatId: -100, name: "Devnet test", createdBy: 1 }, { store });
    expect((await detachChatCircle(-100, { store }))?.circle).toBe(C);
    expect(await getCircleForChat(-100, { store })).toBeNull();
    expect(await detachChatCircle(-100, { store })).toBeNull();
  });
});
