import { describe, expect, it } from "vitest";

import {
  calculateIvRanges,
  defaultBreederGender,
  detectPerfectIvs,
  formatIvSet,
  isFixedGenderRatio,
  possibleHiddenPowers,
  possibleIvsForStat,
  resolveCalculatedIvs,
  statBoundsAt,
} from "./iv-calc";
import { calculateStats, uniformSpread, type StatSpread } from "./stats";

const LATIOS_BASE: StatSpread = {
  hp: 80,
  attack: 90,
  defense: 80,
  spAttack: 130,
  spDefense: 110,
  speed: 110,
};

const TIMID = {
  increasedStat: "speed" as const,
  decreasedStat: "attack" as const,
};
const HARDY = { increasedStat: null, decreasedStat: null };

describe("iv-calc", () => {
  it("recovers exact IVs at Lv 100 including nature and EVs", () => {
    const ivs: StatSpread = {
      hp: 31,
      attack: 30,
      defense: 31,
      spAttack: 30,
      spDefense: 31,
      speed: 30,
    };
    const evs: StatSpread = {
      hp: 4,
      attack: 0,
      defense: 0,
      spAttack: 252,
      spDefense: 0,
      speed: 252,
    };
    const observed = calculateStats({
      base: LATIOS_BASE,
      level: 100,
      ivs,
      evs,
      nature: TIMID,
    });

    const result = calculateIvRanges({
      base: LATIOS_BASE,
      nature: TIMID,
      snapshots: [{ level: 100, stats: observed, evs }],
    });

    expect(result.hasConflict).toBe(false);
    expect(result.byStat.hp.possible).toEqual([31]);
    expect(result.byStat.attack.possible).toEqual([30]);
    expect(result.byStat.defense.possible).toEqual([31]);
    expect(result.byStat.spAttack.possible).toEqual([30]);
    expect(result.byStat.spDefense.possible).toEqual([31]);
    expect(result.byStat.speed.possible).toEqual([30]);
    // 31/30/31/30/31/30 (SpA/SpD/Spe) -> Hidden Power Fire 70!
    expect(result.hiddenPowers).toEqual([
      { type: "fire", minPower: 70, maxPower: 70 },
    ]);
  });

  it("narrows IV ranges across multiple Rare Candy level snapshots", () => {
    const ivs: StatSpread = {
      hp: 29,
      attack: 7,
      defense: 18,
      spAttack: 31,
      spDefense: 24,
      speed: 30,
    };
    const zeroEvs = uniformSpread(0);
    const snap50 = {
      level: 50,
      stats: calculateStats({
        base: LATIOS_BASE,
        level: 50,
        ivs,
        evs: zeroEvs,
        nature: TIMID,
      }),
      evs: zeroEvs,
    };
    const snap51 = {
      level: 51,
      stats: calculateStats({
        base: LATIOS_BASE,
        level: 51,
        ivs,
        evs: zeroEvs,
        nature: TIMID,
      }),
      evs: zeroEvs,
    };

    const single = calculateIvRanges({
      base: LATIOS_BASE,
      nature: TIMID,
      snapshots: [snap50],
    });
    // At Lv 50 each stat value corresponds to 2 IVs.
    expect(single.byStat.hp.possible).toEqual([28, 29]);
    expect(single.byStat.speed.possible).toEqual([30, 31]);

    const both = calculateIvRanges({
      base: LATIOS_BASE,
      nature: TIMID,
      snapshots: [snap50, snap51],
    });
    expect(both.hasConflict).toBe(false);
    expect(both.byStat.hp.possible).toEqual([29]);
    expect(both.byStat.speed.possible).toEqual([30]);
  });

  it("narrows IV parity using a known Hidden Power type (e.g. Kecleon test)", () => {
    // At Lv 50 with 0 EVs, IVs 31/30/31/30/31/30 produce [30, 31] per stat.
    const ivs: StatSpread = {
      hp: 31,
      attack: 30,
      defense: 31,
      spAttack: 30,
      spDefense: 31,
      speed: 30,
    };
    const zeroEvs = uniformSpread(0);
    const observed = calculateStats({
      base: LATIOS_BASE,
      level: 50,
      ivs,
      evs: zeroEvs,
      nature: HARDY,
    });

    const result = calculateIvRanges({
      base: LATIOS_BASE,
      nature: HARDY,
      snapshots: [{ level: 50, stats: observed, evs: zeroEvs }],
      hiddenPowerType: "fire",
    });

    // Hidden Power Fire requires odd HP, even Atk, odd Def, even Spe, even SpA, odd SpD
    // wait: Fire can be typeBits 36..39 (odd/even combos); at least Speed & SpA parity narrow!
    expect(result.hasConflict).toBe(false);
    expect(result.hiddenPowers).toEqual([
      { type: "fire", minPower: 70, maxPower: 70 },
    ]);
    // Speed must be even (30) for Fire (typeBits 36..39 has bit 3 = 0 -> even Speed)
    expect(result.byStat.speed.possible).toEqual([30]);
  });

  it("applies Emerald Stats Judge best-stat and tier constraints", () => {
    const zeroEvs = uniformSpread(0);
    const observed = calculateStats({
      base: LATIOS_BASE,
      level: 50,
      ivs: {
        hp: 28,
        attack: 10,
        defense: 20,
        spAttack: 31,
        spDefense: 25,
        speed: 30,
      },
      evs: zeroEvs,
      nature: HARDY,
    });

    const result = calculateIvRanges({
      base: LATIOS_BASE,
      nature: HARDY,
      snapshots: [{ level: 50, stats: observed, evs: zeroEvs }],
      judge: { bestStat: "spAttack", tier: "flawless" },
    });

    expect(result.hasConflict).toBe(false);
    expect(result.byStat.spAttack.possible).toEqual([31]);

    // If Judge says best stat is "outstanding" (26–30), SpA must be 30 and no stat can be 31.
    const capped = calculateIvRanges({
      base: LATIOS_BASE,
      nature: HARDY,
      snapshots: [{ level: 50, stats: observed, evs: zeroEvs }],
      judge: { bestStat: "spAttack", tier: "outstanding" },
    });
    expect(capped.byStat.spAttack.possible).toEqual([30]);
    expect(capped.byStat.speed.possible).toEqual([30]);
  });

  it("handles Shedinja's fixed 1 HP", () => {
    expect(possibleIvsForStat("hp", 1, 50, 0, 0, 1)).toHaveLength(32);
    expect(possibleIvsForStat("hp", 1, 50, 0, 0, 2)).toEqual([]);
    expect(statBoundsAt("hp", 1, 50, 0, HARDY)).toEqual({ min: 1, max: 1 });
  });

  it("computes exact Hidden Power power ranges for small IV sets", () => {
    const hps = possibleHiddenPowers({
      hp: [31],
      attack: [30],
      defense: [30],
      speed: [31],
      spAttack: [31],
      spDefense: [31],
    });
    expect(hps).toEqual([{ type: "ice", minPower: 70, maxPower: 70 }]);
  });

  it("formats IV sets cleanly", () => {
    expect(formatIvSet([])).toBe("Invalid");
    expect(formatIvSet([31])).toBe("31");
    expect(formatIvSet([28, 29, 30, 31])).toBe("28–31");
    expect(formatIvSet([28, 30])).toBe("28, 30");
    expect(formatIvSet([15, 17, 19, 21])).toBe("15–21 (odd)");
    expect(formatIvSet([14, 16, 18, 20])).toBe("14–20 (even)");
  });

  it("resolves calculated IVs for saving to a team member while preserving untouched stats", () => {
    const zeroEvs = uniformSpread(0);
    const result = calculateIvRanges({
      base: LATIOS_BASE,
      nature: HARDY,
      snapshots: [
        {
          level: 50,
          stats: {
            hp: null,
            attack: null,
            defense: null,
            spAttack: 150, // exact 31 at Lv 50? Let's check with exact calc below
            spDefense: null,
            speed: null,
          },
          evs: zeroEvs,
        },
      ],
      judge: { bestStat: "spAttack", tier: "flawless" },
    });
    const fallback = {
      hp: 12,
      attack: 5,
      defense: 20,
      spAttack: 10,
      spDefense: 18,
      speed: 25,
    };
    const resolved = resolveCalculatedIvs(result, fallback);
    expect(resolved.ivs.spAttack).toBe(31);
    expect(resolved.exactStats).toContain("spAttack");
    expect(resolved.ivs.hp).toBe(12);
    expect(resolved.ivs.attack).toBe(5);

    const perfect = detectPerfectIvs(result);
    expect(perfect.confirmed).toEqual(["spAttack"]);
  });

  it("maps Gen 3 gender ratios to breeder genders", () => {
    expect(defaultBreederGender(255)).toBe("genderless");
    expect(defaultBreederGender(254)).toBe("female");
    expect(defaultBreederGender(0)).toBe("male");
    expect(defaultBreederGender(127)).toBe("male");
    expect(isFixedGenderRatio(255)).toBe(true);
    expect(isFixedGenderRatio(254)).toBe(true);
    expect(isFixedGenderRatio(0)).toBe(true);
    expect(isFixedGenderRatio(127)).toBe(false);
  });
});
