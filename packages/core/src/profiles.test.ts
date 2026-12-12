import { describe, expect, it } from "vitest";
import { createMemoryProfileStore, getCircleProfile, normaliseGoal, saveCircleProfile, GoalInput } from "./profiles";

const CIRCLE = "G1JTiPLjcm3qCLLwKQVzaakiyaS43MAZGhxNJaGonZvt";
const WALLET = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";

describe("circle profiles", () => {
  it("saves once: the first write wins", async () => {
    const store = createMemoryProfileStore();
    const base = { circle: CIRCLE, adminWallet: WALLET, goal: null, isPrivate: false };
    expect(await saveCircleProfile({ ...base, name: "Market women" }, { store })).toBe(true);
    expect(await saveCircleProfile({ ...base, name: "Hijacked" }, { store })).toBe(false);
    expect((await getCircleProfile(CIRCLE, { store }))?.name).toBe("Market women");
  });

  it("refuses bad addresses and empty names", async () => {
    const store = createMemoryProfileStore();
    await expect(saveCircleProfile({ circle: "nope", adminWallet: WALLET, name: "x", goal: null, isPrivate: false }, { store })).rejects.toThrow();
    await expect(saveCircleProfile({ circle: CIRCLE, adminWallet: WALLET, name: "  ", goal: null, isPrivate: false }, { store })).rejects.toThrow();
  });

  it("normalises an empty goal to null", () => {
    expect(normaliseGoal(undefined)).toBeNull();
    expect(normaliseGoal({ label: "   " })).toBeNull();
    expect(normaliseGoal({ label: " Shop rent ", category: "rent" })).toEqual({ label: "Shop rent", category: "rent", targetDate: null });
  });

  it("validates goal input", () => {
    expect(GoalInput.safeParse({ category: "rent", targetDate: "2027-03-31" }).success).toBe(true);
    expect(GoalInput.safeParse({ category: "car" }).success).toBe(false);
    expect(GoalInput.safeParse({ targetDate: "2027-02-30" }).success).toBe(false);
    expect(GoalInput.safeParse({ label: "x".repeat(81) }).success).toBe(false);
  });
});
