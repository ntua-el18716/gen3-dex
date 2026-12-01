import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { getTypeChart } from "@/db/damage-queries";
import type { Db } from "@/db/queries";
import * as schema from "@/db/schema";

import {
  analyzeTeamCoverage,
  defensiveProfile,
  formatDefenseMultiplier,
  offensiveProfile,
} from "./type-matchups";

let sqlite: Database.Database;
let db: Db;

beforeAll(() => {
  sqlite = new Database(path.resolve("assets/db/gen3.db"), { readonly: true });
  db = drizzle(sqlite, { schema });
});

afterAll(() => {
  sqlite.close();
});

describe("type-matchups (Gen 3 chart)", () => {
  it("computes Swampert's 4× Grass weakness and Electric immunity", () => {
    const chart = getTypeChart(db);
    const swampert = defensiveProfile("water", "ground", chart, [
      "ABILITY_TORRENT",
    ]);
    expect(swampert.quadWeak).toEqual(["grass"]);
    expect(swampert.weak).toEqual([]);
    expect(swampert.immune).toEqual(["electric"]);
    expect(swampert.resist).toEqual(
      expect.arrayContaining(["fire", "poison", "rock", "steel"]),
    );
  });

  it("applies guaranteed defensive abilities (Levitate, Wonder Guard) and notes optional ones", () => {
    const chart = getTypeChart(db);
    const flygon = defensiveProfile("ground", "dragon", chart, [
      "ABILITY_LEVITATE",
    ]);
    expect(flygon.immune).toEqual(
      expect.arrayContaining(["electric", "ground"]),
    );
    expect(flygon.quadWeak).toEqual(["ice"]);
    expect(flygon.abilityNotes).toHaveLength(1);
    expect(flygon.abilityNotes[0]!.guaranteed).toBe(true);

    const shedinja = defensiveProfile("bug", "ghost", chart, [
      "ABILITY_WONDER_GUARD",
    ]);
    expect(shedinja.weak.sort()).toEqual(
      ["dark", "fire", "flying", "ghost", "rock"].sort(),
    );
    expect(shedinja.immune).toHaveLength(12);

    // Snorlax can have Immunity OR Thick Fat — note as optional, don't force resist
    const snorlax = defensiveProfile("normal", null, chart, [
      "ABILITY_IMMUNITY",
      "ABILITY_THICK_FAT",
    ]);
    expect(snorlax.resist).toEqual([]);
    expect(snorlax.abilityNotes).toHaveLength(1);
    expect(snorlax.abilityNotes[0]!.guaranteed).toBe(false);
  });

  it("identifies Gen 3 Steel resistances (including Ghost & Dark in Gen 3!)", () => {
    const chart = getTypeChart(db);
    const metagross = defensiveProfile("steel", "psychic", chart, [
      "ABILITY_CLEAR_BODY",
    ]);
    // In Gen 3, Steel still resisted Ghost and Dark, cancelling Psychic's weakness!
    expect(metagross.multipliers.ghost).toBe(1);
    expect(metagross.multipliers.dark).toBe(1);
    expect(metagross.weak.sort()).toEqual(["fire", "ground"]);
  });

  it("computes team weaknesses, unresisted threats and offensive coverage", () => {
    const chart = getTypeChart(db);
    const summary = analyzeTeamCoverage(
      [
        {
          type1: "dragon",
          type2: "flying",
          abilityKey: "ABILITY_INTIMIDATE",
          attackingMoveTypes: ["flying", "ground", "fire"],
        },
        {
          type1: "grass",
          type2: null,
          abilityKey: "ABILITY_OVERGROW",
          attackingMoveTypes: ["grass", "dragon"],
        },
      ],
      chart,
    );
    expect(summary.unresistedWeaknesses).toContain("ice");
    const iceRow = summary.rows.find((r) => r.type === "ice")!;
    expect(iceRow.weak).toBe(2);
    expect(iceRow.quadWeak).toBe(1);
    expect(iceRow.perMemberDefense).toEqual([4, 2]);
    expect(iceRow.perMemberOffense).toEqual([true, false]);

    const waterRow = summary.rows.find((r) => r.type === "water")!;
    expect(waterRow.superEffectiveMoves).toBe(1);
    expect(waterRow.superEffectiveMembers).toBe(1);
    expect(waterRow.perMemberOffense).toEqual([false, true]);

    expect(formatDefenseMultiplier(0)).toBe("0×");
    expect(formatDefenseMultiplier(0.25)).toBe("¼×");
    expect(formatDefenseMultiplier(0.5)).toBe("½×");
    expect(formatDefenseMultiplier(1)).toBe("1×");
    expect(formatDefenseMultiplier(2)).toBe("2×");
    expect(formatDefenseMultiplier(4)).toBe("4×");
  });

  it("computes Gen 3 offensive profiles (including Steel resisting Ghost & Dark)", () => {
    const chart = getTypeChart(db);

    const ghost = offensiveProfile("ghost", chart);
    expect(ghost.superEffective.sort()).toEqual(["ghost", "psychic"]);
    expect(ghost.notVeryEffective.sort()).toEqual(["dark", "steel"]);
    expect(ghost.noEffect).toEqual(["normal"]);

    const dark = offensiveProfile("dark", chart);
    expect(dark.superEffective.sort()).toEqual(["ghost", "psychic"]);
    expect(dark.notVeryEffective.sort()).toEqual(["dark", "fighting", "steel"]);
    expect(dark.noEffect).toEqual([]);

    const ground = offensiveProfile("ground", chart);
    expect(ground.superEffective.sort()).toEqual([
      "electric",
      "fire",
      "poison",
      "rock",
      "steel",
    ]);
    expect(ground.notVeryEffective.sort()).toEqual(["bug", "grass"]);
    expect(ground.noEffect).toEqual(["flying"]);
  });
});
