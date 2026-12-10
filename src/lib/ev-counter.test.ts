import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  applyEvBerry,
  applyEvGain,
  applyVitamin,
  canUseEvBerry,
  canUseVitamin,
  defaultEvCounter,
  EV_BERRY_DROP,
  EV_VITAMIN_GAIN,
  EV_VITAMIN_LIMIT,
  formatEvGainSummary,
  kosRemaining,
  parseEvCounterState,
  remainingToTarget,
  serializeEvCounterState,
  setEvTarget,
} from "./ev-counter";
import { STAT_SHORT } from "./stat-labels";
import { uniformSpread } from "./stats";
import { evTotal, MAX_EV, MAX_EV_TOTAL } from "./teams";

describe("Live EV counter logic", () => {
  it("applies base yields scaled by Macho Brace / Pokérus bonus", () => {
    const start = uniformSpread(0);
    const { next, added, totalAdded } = applyEvGain(
      start,
      { attack: 1, speed: 1 },
      4,
    );
    expect(next.attack).toBe(4);
    expect(next.speed).toBe(4);
    expect(added).toEqual({ attack: 4, speed: 4 });
    expect(totalAdded).toBe(8);
  });

  it("caps individual stats at 255 and total EVs at 510", () => {
    const nearStatCap = { ...uniformSpread(0), speed: 253 };
    const r1 = applyEvGain(nearStatCap, { speed: 2 }, 4);
    expect(r1.next.speed).toBe(255);
    expect(r1.totalAdded).toBe(2);

    const nearTotalCap = {
      ...uniformSpread(0),
      attack: 252,
      speed: 252,
      hp: 3,
    };
    const r2 = applyEvGain(nearTotalCap, { hp: 2 }, 4);
    expect(r2.next.hp).toBe(6);
    expect(evTotal(r2.next)).toBe(510);
    expect(r2.totalAdded).toBe(3);

    // At 510 total, further KOs add nothing
    const r3 = applyEvGain(r2.next, { defense: 3 }, 4);
    expect(r3.totalAdded).toBe(0);
    expect(r3.next).toEqual(r2.next);
  });

  it("applies Gen 3 vitamins (+10 capped at 100 per stat and 510 total)", () => {
    const start = { ...uniformSpread(0), attack: 95 };
    expect(canUseVitamin(start, "attack")).toBe(true);
    const r1 = applyVitamin(start, "attack");
    expect(r1.next.attack).toBe(100);
    expect(r1.added).toBe(5);
    expect(canUseVitamin(r1.next, "attack")).toBe(false);

    // Vitamin does nothing at or above 100
    const r2 = applyVitamin(r1.next, "attack");
    expect(r2.added).toBe(0);

    // Vitamin respects remaining 510 total budget
    const tight = { ...uniformSpread(0), attack: 255, speed: 250 };
    const r3 = applyVitamin(tight, "hp");
    expect(r3.next.hp).toBe(5);
    expect(r3.added).toBe(5);
    expect(evTotal(r3.next)).toBe(510);
  });

  it("applies Emerald EV-reducing berries (−10 straight down to 0, no Gen 4 100-cap)", () => {
    const high = { ...uniformSpread(0), speed: 252 };
    expect(canUseEvBerry(high, "speed")).toBe(true);
    const r1 = applyEvBerry(high, "speed");
    expect(r1.next.speed).toBe(242);
    expect(r1.removed).toBe(10);

    const low = { ...uniformSpread(0), speed: 4 };
    const r2 = applyEvBerry(low, "speed");
    expect(r2.next.speed).toBe(0);
    expect(r2.removed).toBe(4);
    expect(canUseEvBerry(r2.next, "speed")).toBe(false);
  });

  it("computes remaining EVs and KOs to target respecting the 510 budget", () => {
    const evs = { ...uniformSpread(0), attack: 252, speed: 240 };
    const targets = setEvTarget(
      setEvTarget(uniformSpread(0), "speed", 252),
      "hp",
      20,
    );
    expect(remainingToTarget(evs, targets, "speed")).toBe(12);
    expect(kosRemaining(12, 1, 1)).toBe(12);
    expect(kosRemaining(12, 1, 4)).toBe(3);
    expect(kosRemaining(12, 2, 4)).toBe(2);

    // Total is 492 -> only 18 budget left, even though HP target wants 20
    expect(remainingToTarget(evs, targets, "hp")).toBe(18);
  });

  it("formats EV gain summaries cleanly", () => {
    expect(formatEvGainSummary({ attack: 4, speed: 8 }, STAT_SHORT)).toBe(
      "+4 Atk, +8 Spe",
    );
  });

  it("round-trips persisted EV counter state and clamps corrupt data", () => {
    const state = {
      evs: { ...uniformSpread(0), spAttack: 120, speed: 252 },
      targets: { ...uniformSpread(0), spAttack: 252, speed: 252, hp: 6 },
      bonus: 4 as const,
    };
    expect(parseEvCounterState(serializeEvCounterState(state))).toEqual(state);

    // Invalid JSON falls back safely
    expect(parseEvCounterState("{bad")).toEqual(defaultEvCounter());

    // Over-cap EVs get clamped to 510 total
    const clamped = parseEvCounterState(
      JSON.stringify({
        evs: { hp: 300, attack: 300, defense: 300 },
        bonus: 99,
      }),
    );
    expect(evTotal(clamped.evs)).toBeLessThanOrEqual(MAX_EV_TOTAL);
    expect(clamped.evs.hp).toBeLessThanOrEqual(MAX_EV);
    expect(clamped.bonus).toBe(1);

    // Optional Exp. Share state round-trips cleanly
    const withShare = {
      ...state,
      expShare: {
        enabled: true,
        evs: { ...uniformSpread(0), attack: 40, speed: 60 },
        targets: { ...uniformSpread(0), attack: 252, speed: 252 },
        pokerus: true,
      },
    };
    expect(parseEvCounterState(serializeEvCounterState(withShare))).toEqual(
      withShare,
    );
  });

  it("matches pret/pokeemerald EV constants when source tree is present", () => {
    const headerPath = resolve(
      process.cwd(),
      "data-src/pokeemerald/include/constants/pokemon.h",
    );
    if (!existsSync(headerPath)) return;
    const header = readFileSync(headerPath, "utf8");
    expect(header).toContain(`#define MAX_PER_STAT_EVS ${MAX_EV}`);
    expect(header).toContain(`#define MAX_TOTAL_EVS ${MAX_EV_TOTAL}`);
    expect(header).toContain(`#define EV_ITEM_RAISE_LIMIT ${EV_VITAMIN_LIMIT}`);
    expect(EV_VITAMIN_GAIN).toBe(10);
    expect(EV_BERRY_DROP).toBe(10);
  });
});
