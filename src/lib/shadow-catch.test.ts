import { describe, expect, it } from "vitest";

import { captureChance } from "./catch-rate";
import {
  chanceText,
  hpLeft,
  snagBalls,
  snagChances,
  typicalMaxHp,
} from "./shadow-catch";

const bonuses = (...args: Parameters<typeof snagBalls>) =>
  new Map(snagBalls(...args).map((b) => [b.name, b.bonus]));

describe("snagBalls", () => {
  it("offers Net Balls for Water and Bug types only", () => {
    const at = { battleLevel: 50, type2: null };
    expect(bonuses({ ...at, type1: "water" }).get("Net Ball")).toBe(30);
    expect(bonuses({ ...at, type1: "fire" }).has("Net Ball")).toBe(false);
    expect(
      bonuses({ ...at, type1: "grass", type2: "bug" }).has("Net Ball"),
    ).toBe(true);
  });

  it("offers Nest Balls while they beat a Poké Ball (below Lv 30)", () => {
    const at = (battleLevel: number) =>
      bonuses({ battleLevel, type1: "normal", type2: null }).get("Nest Ball");
    expect(at(11)).toBe(29);
    expect(at(29)).toBe(11);
    expect(at(30)).toBeUndefined();
  });
});

describe("snagChances", () => {
  const lugia = {
    type1: "psychic" as const,
    type2: "flying" as const,
    battleLevel: 53,
    catchRate: 3,
    baseHp: 106,
  };

  it("uses the Shadow catch rate, HP and status", () => {
    const [poke] = snagChances(lugia, "one", "sleep");
    const maxHp = typicalMaxHp(106, 53);
    expect(poke).toEqual({
      name: "Poké Ball",
      chance: captureChance(3, { maxHp, hp: 1, status: "sleep" }),
    });
    const full = snagChances(lugia, "full", "none")[0]!.chance;
    expect(full).toBeLessThan(poke!.chance);
  });

  it("keeps at least 1 HP", () => {
    expect(hpLeft(3, "quarter")).toBe(1);
    expect(hpLeft(101, "half")).toBe(50);
  });
});

describe("chanceText", () => {
  it("only says 100% when it's certain", () => {
    expect(chanceText(1)).toBe("100%");
    expect(chanceText(0.9996)).toBe(">99.9%");
    expect(chanceText(0.0004)).toBe("<0.1%");
    expect(chanceText(0.0617)).toBe("6.2%");
  });
});
