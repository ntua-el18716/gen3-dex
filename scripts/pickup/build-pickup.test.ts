import { describe, expect, it } from "vitest";

import {
  EMERALD_PICKUP,
  FRLG_PICKUP,
  RUBY_SAPPHIRE_PICKUP,
} from "@/generated/pickup";

describe("Gen 3 Pickup tables", () => {
  it("Ruby/Sapphire rates sum to 100% and include 10% Rare Candy", () => {
    const sum = RUBY_SAPPHIRE_PICKUP.reduce((s, r) => s + r.rate, 0);
    expect(sum).toBe(100);
    expect(
      RUBY_SAPPHIRE_PICKUP.find((r) => r.name === "Rare Candy")?.rate,
    ).toBe(10);
    expect(
      RUBY_SAPPHIRE_PICKUP.find((r) => r.name === "King's Rock")?.rate,
    ).toBe(1);
  });

  it("FireRed/LeafGreen rates sum to 100% and include TM10 and Belue Berry", () => {
    const sum = FRLG_PICKUP.reduce((s, r) => s + r.rate, 0);
    expect(sum).toBe(100);
    expect(FRLG_PICKUP.find((r) => r.name === "Oran Berry")?.rate).toBe(15);
    expect(FRLG_PICKUP.find((r) => r.name === "TM10")?.rate).toBe(5);
    expect(FRLG_PICKUP.find((r) => r.name === "Belue Berry")?.rate).toBe(1);
  });

  it("Emerald has 10 level brackets summing to 100%, with Leftovers and TM26 at Lv 91–100", () => {
    expect(EMERALD_PICKUP).toHaveLength(10);
    for (const b of EMERALD_PICKUP) {
      const sum = b.slots.reduce((s, r) => s + r.rate, 0);
      expect(sum).toBe(100);
      expect(b.slots.filter((s) => s.rare)).toHaveLength(2);
    }
    const top = EMERALD_PICKUP[9]!;
    expect(top.minLevel).toBe(91);
    expect(top.maxLevel).toBe(100);
    const rareNames = top.slots.filter((s) => s.rare).map((s) => s.name);
    expect(rareNames).toEqual(["Leftovers", "TM26"]);
  });
});
