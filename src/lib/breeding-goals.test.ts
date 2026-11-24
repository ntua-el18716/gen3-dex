import { describe, expect, it } from "vitest";

import {
  calculateGen3IvOdds,
  createBreedingGoal,
  parseBreedingGoals,
  serializeBreedingGoals,
  toggleStatInList,
} from "./breeding-goals";

describe("breeding-goals", () => {
  it("computes exact R/S/FR/LG 3-distinct-stat IV inheritance odds", () => {
    // Both parents have 31 HP:
    // HP is inherited in 3/6 = 50% of eggs (100% chance of 31),
    // or not inherited in 50% of eggs (1/32 chance of 31).
    // Exact prob = 0.5 * 1 + 0.5 * (1/32) = 33/64.
    const singleStat = calculateGen3IvOdds({
      game: "firered",
      targetIvs: ["hp"],
      motherIvs: ["hp"],
      fatherIvs: ["hp"],
      hasTargetNature: false,
      everstone: false,
    });
    expect(singleStat.ivProbability).toBeCloseTo(33 / 64, 10);

    // 3 target IVs all 31 on BOTH parents in R/S/FRLG:
    // C(3,3)/C(6,3) = 1/20 all 3 inherited -> 1
    // C(3,2)*C(3,1)/20 = 9/20 two inherited -> 1/32
    // C(3,1)*C(3,2)/20 = 9/20 one inherited -> 1/1024
    // C(3,3)/20 = 1/20 none inherited -> 1/32768
    const threeStats = calculateGen3IvOdds({
      game: "ruby",
      targetIvs: ["hp", "attack", "speed"],
      motherIvs: ["hp", "attack", "speed"],
      fatherIvs: ["hp", "attack", "speed"],
      hasTargetNature: false,
      everstone: false,
    });
    const expected =
      1 / 20 + (9 / 20) * (1 / 32) + (9 / 20) * (1 / 1024) + 1 / 20 / 32768;
    expect(threeStats.ivProbability).toBeCloseTo(expected, 10);
  });

  it("models Emerald's shrinking-pool quirk (HP hardest to inherit, Everstone = 52%)", () => {
    // In Emerald, HP is ONLY eligible in Pick 1 (1/6) and never overwritten.
    // With 31 HP on both parents: prob = 1/6 * 1 + 5/6 * (1/32).
    const emeraldHp = calculateGen3IvOdds({
      game: "emerald",
      targetIvs: ["hp"],
      motherIvs: ["hp"],
      fatherIvs: ["hp"],
      hasTargetNature: false,
      everstone: false,
    });
    expect(emeraldHp.ivProbability).toBeCloseTo(1 / 6 + 5 / 6 / 32, 10);

    // Speed is in all 3 pools (1/6, 1/5, 1/4) -> much easier to pass than HP in Emerald!
    const emeraldSpe = calculateGen3IvOdds({
      game: "emerald",
      targetIvs: ["speed"],
      motherIvs: ["speed"],
      fatherIvs: ["speed"],
      hasTargetNature: true,
      everstone: true,
    });
    expect(emeraldSpe.ivProbability).toBeGreaterThan(emeraldHp.ivProbability);
    expect(emeraldSpe.natureProbability).toBeCloseTo(13 / 25, 10);
  });

  it("round-trips goals through JSON and toggles stats cleanly", () => {
    const goal = createBreedingGoal(
      {
        pokemonId: 373,
        game: "emerald",
        natureId: 3,
        eggMoveIds: [349],
        targetIvs: ["hp", "attack", "speed"],
      },
      1000,
    );
    expect(goal.everstone).toBe(true);
    expect(goal.eggMovesDone).toBe(false);
    expect(toggleStatInList(goal.targetIvs, "attack")).toEqual(["hp", "speed"]);
    expect(toggleStatInList(goal.targetIvs, "defense")).toEqual([
      "hp",
      "attack",
      "speed",
      "defense",
    ]);

    const restored = parseBreedingGoals(serializeBreedingGoals([goal]));
    expect(restored).toHaveLength(1);
    expect(restored[0]!.pokemonId).toBe(373);
    expect(restored[0]!.targetIvs).toEqual(["hp", "attack", "speed"]);
  });
});
