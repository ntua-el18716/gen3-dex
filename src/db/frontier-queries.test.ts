import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { frontierStats } from "@/lib/frontier";

import {
  getDomeSets,
  getDomeTrainers,
  getFactoryIvTable,
  getFactorySets,
  getFrontierBrain,
  getPikeTrainerSets,
  getPikeWildMons,
  getPossibleSets,
  getPyramidPickupItems,
  getPyramidTrainerSets,
  getPyramidWildMons,
  getSetDetails,
  getTrainersForBattle,
} from "./frontier-queries";
import * as schema from "./schema";

const DB_PATH = path.resolve("assets/db/gen3.db");
const METAGROSS = 376;
const DRAGONITE = 149;

describe.skipIf(!existsSync(DB_PATH))("Battle Frontier queries", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  describe("getTrainersForBattle", () => {
    const ids = (battle: number) =>
      getTrainersForBattle(db, battle).trainers.map((t) => t.id);
    const span = (battle: number) => {
      const all = ids(battle);
      return [all[0], all.at(-1), all.length];
    };

    it("uses the challenge's range, and a harder one for its 7th battle", () => {
      expect(span(1)).toEqual([0, 99, 100]);
      expect(span(6)).toEqual([0, 99, 100]);
      expect(span(7)).toEqual([100, 119, 20]);
      expect(span(8)).toEqual([80, 119, 40]);
      expect(span(14)).toEqual([120, 139, 20]);
    });

    it("stays on the last range from the 8th challenge on", () => {
      expect(span(57)).toEqual([200, 299, 100]);
      expect(span(63)).toEqual([200, 299, 100]);
      expect(span(500)).toEqual([200, 299, 100]);
    });

    it("gives early trainers low IVs", () => {
      const { trainers } = getTrainersForBattle(db, 1);
      expect(new Set(trainers.map((t) => t.fixedIv))).toEqual(new Set([3]));
      expect(trainers[0]).toMatchObject({ name: "Brady", fixedIv: 3 });
    });
  });

  describe("getPossibleSets", () => {
    it("finds nothing when no trainer of that battle uses the species", () => {
      expect(
        getPossibleSets(db, {
          battle: 1,
          levelMode: "50",
          pokemonId: METAGROSS,
        }),
      ).toEqual([]);
    });

    it("lists late-streak Metagross sets with their possible IVs", () => {
      const sets = getPossibleSets(db, {
        battle: 60,
        levelMode: "50",
        pokemonId: METAGROSS,
      });
      expect(sets).toHaveLength(8);
      for (const set of sets) {
        expect(set.species).toBe("Metagross");
        expect(set.trainerIds.every((t) => t >= 200 && t <= 299)).toBe(true);
        expect([21, 31]).toEqual(expect.arrayContaining(set.possibleIvs));
      }
    });

    it("keeps high-tier sets out of Level 50", () => {
      const at = (levelMode: "50" | "open") =>
        getPossibleSets(db, { battle: 60, levelMode, pokemonId: DRAGONITE });
      expect(at("50").some((s) => s.openLevelOnly)).toBe(false);
      expect(at("open").some((s) => s.openLevelOnly)).toBe(true);
      expect(at("open").length).toBeGreaterThan(at("50").length);
    });

    it("narrows to one trainer, and only if they can appear", () => {
      const brady = getPossibleSets(db, {
        battle: 1,
        levelMode: "50",
        trainerId: 0,
      });
      expect(brady.length).toBeGreaterThan(0);
      expect(brady.every((s) => s.trainerIds.join() === "0")).toBe(true);
      expect(
        getPossibleSets(db, { battle: 60, levelMode: "50", trainerId: 0 }),
      ).toEqual([]);
    });
  });

  describe("getSetDetails + frontierStats", () => {
    it("reproduces a known Lv 50 stat line", () => {
      // FRONTIER_MON_METAGROSS_1 (Adamant, 170 Atk/Spe/SpD) with 31 IVs, as
      // in src/lib/stats.test.ts.
      const [set] = getSetDetails(db, [466]);
      expect(set).toMatchObject({ species: "Metagross", nature: "Adamant" });
      expect(frontierStats(set!, 50, 31)).toEqual({
        hp: 155,
        attack: 193,
        defense: 150,
        speed: 111,
        spAttack: 103,
        spDefense: 131,
      });
    });
  });

  describe("getFrontierBrain", () => {
    it("has Anabel's teams and schedule", () => {
      const anabel = getFrontierBrain(db, "tower")!;
      expect(anabel).toMatchObject({
        name: "Anabel",
        trainerClass: "Salon Maiden",
        silverAt: 35,
        goldAt: 70,
      });
      expect(anabel.silver.map((m) => m.species)).toEqual([
        "Alakazam",
        "Entei",
        "Snorlax",
      ]);
      expect(anabel.gold.map((m) => m.species)).toEqual([
        "Raikou",
        "Latios",
        "Snorlax",
      ]);
      expect(anabel.silver[0]).toMatchObject({
        item: "BrightPowder",
        nature: "Modest",
        fixedIv: 24,
        moves: ["ThunderPunch", "Fire Punch", "Ice Punch", "Disable"],
      });
    });

    it("has no fixed team for the Factory's Brain", () => {
      const noland = getFrontierBrain(db, "factory")!;
      expect(noland.name).toBe("Noland");
      expect(noland.silver).toEqual([]);
      expect(noland.gold).toEqual([]);
    });
  });

  describe("getFactorySets", () => {
    it("draws from the challenge's range, whatever the trainer", () => {
      const first = getFactorySets(db, { battle: 1, levelMode: "50" });
      const ids = first.sets.map((s) => s.id);
      expect(Math.min(...ids)).toBe(110);
      expect(Math.max(...ids)).toBe(199);
      // Challenges after 7 reuse 7.
      const late = getFactorySets(db, { battle: 99, levelMode: "50" });
      expect(late.rangeChallenge).toBe(7);
      expect(late.sets.every((s) => !s.openLevelOnly)).toBe(true);
    });

    it("never gives Unown, and filters by species", () => {
      const open = getFactorySets(db, { battle: 50, levelMode: "open" });
      expect(open.sets.some((s) => s.species === "Unown")).toBe(false);
      expect(open.sets.some((s) => s.openLevelOnly)).toBe(true);
      const metagross = getFactorySets(db, {
        battle: 50,
        levelMode: "open",
        pokemonId: METAGROSS,
      });
      expect(metagross.sets.length).toBeGreaterThan(0);
      expect(metagross.sets.every((s) => s.pokemonId === METAGROSS)).toBe(true);
    });

    it("reads the IV table", () => {
      expect(getFactoryIvTable(db).map((r) => [r.iv, r.lastBattleIv])).toEqual([
        [3, 6],
        [6, 9],
        [9, 12],
        [12, 15],
        [15, 18],
        [21, 31],
        [31, 31],
        [31, 31],
      ]);
    });
  });

  describe("getPikeWildMons", () => {
    it("picks the tier from rooms cleared, with chances that sum to 100", () => {
      const early = getPikeWildMons(db, { levelMode: "50", roomsCleared: 0 });
      expect(early.tier).toBe(0);
      expect(early.mons.map((m) => [m.species, m.rate])).toEqual([
        ["Seviper", 26],
        ["Milotic", 26],
        ["Dusclops", 48],
      ]);
      expect(early.mons[0]!.moves).toEqual([
        "Toxic",
        "Glare",
        "Body Slam",
        "Sludge Bomb",
      ]);
      expect(early.mons[0]!.moveIds).toHaveLength(4);
      expect(early.mons[0]!.moveTypes).toEqual([
        "poison",
        "normal",
        "normal",
        "poison",
      ]);
      const late = getPikeWildMons(db, {
        levelMode: "open",
        roomsCleared: 841,
      });
      expect(late.tier).toBe(3);
      expect(late.mons[2]!.species).toBe("Wobbuffet");
    });
  });

  describe("getPyramidWildMons", () => {
    it("gives the round's Pokémon that can appear on the floor", () => {
      const first = getPyramidWildMons(db, {
        levelMode: "50",
        floorsCleared: 0,
        floor: 1,
      });
      expect(first.round).toBe(0);
      expect(first.mons.map((m) => [m.species, m.level, m.rate])).toEqual([
        ["Plusle", 35, 60],
        ["Minun", 35, 20],
        ["Pikachu", 37, 15],
        ["Electabuzz", 37, 5],
      ]);
      expect(first.mons[0]!.moveIds).toHaveLength(first.mons[0]!.moves.length);
      expect(first.mons[0]!.moveTypes[0]).toBe("electric");
      const top = getPyramidWildMons(db, {
        levelMode: "50",
        floorsCleared: 0,
        floor: 7,
      });
      expect(top.mons.reduce((sum, m) => sum + m.rate, 0)).toBe(100);
      expect(top.mons.at(-1)!.species).toBe("Jolteon");
    });

    it("cycles back to round 0 after 20 rounds", () => {
      const again = getPyramidWildMons(db, {
        levelMode: "open",
        floorsCleared: 140,
        floor: 1,
      });
      expect(again.round).toBe(0);
    });

    it("resolves every Pyramid pickup item against the item table", () => {
      for (let round = 0; round < 20; round++) {
        const res = getPyramidPickupItems(db, {
          floorsCleared: round * 7,
          floor: (round % 7) + 1,
        });
        expect(res.round).toBe(round);
        expect(res.floorDrops.every((d) => d.itemId !== null)).toBe(true);
        expect(res.abilityDrops.every((d) => d.itemId !== null)).toBe(true);
      }
      // Round 2 floor 1 has Leftovers (3%) and Choice Band (3%).
      const r2f1 = getPyramidPickupItems(db, { floorsCleared: 7, floor: 1 });
      expect(r2f1.floorDrops.find((d) => d.name === "Leftovers")?.rate).toBe(3);
      expect(r2f1.floorDrops.find((d) => d.name === "Choice Band")?.rate).toBe(
        3,
      );
    });
  });

  describe("Battle Dome", () => {
    it("draws opponents from two trainer ranges", () => {
      const first = getDomeTrainers(db, 0);
      expect(first.regular.length).toBeGreaterThan(0);
      expect(first.harder.length).toBeGreaterThan(0);
      expect(Math.max(...first.harder.map((t) => t.id))).toBeGreaterThan(
        Math.max(...first.regular.map((t) => t.id)),
      );
    });

    it("predicts sets from both ranges, like the Tower's", () => {
      const sets = getDomeSets(db, {
        streak: 10,
        levelMode: "open",
        pokemonId: METAGROSS,
      });
      expect(sets.length).toBeGreaterThan(0);
      expect(sets.every((s) => s.pokemonId === METAGROSS)).toBe(true);
      expect(sets.every((s) => s.possibleIvs.length > 0)).toBe(true);
    });
  });

  describe("Pike and Pyramid trainers", () => {
    const ids = (t: { id: number }[]) => t.map((x) => x.id);
    const tower = (battle: number) =>
      ids(getTrainersForBattle(db, battle).trainers);

    it("Pike rooms draw from the Tower's ranges", () => {
      const pike = (roomsCleared: number, room: "single" | "hard" | "double") =>
        ids(
          getPikeTrainerSets(db, { roomsCleared, room, levelMode: "50" })
            .trainers,
        );
      expect(pike(0, "single")).toEqual(tower(1));
      expect(pike(0, "double")).toEqual(tower(1));
      expect(pike(0, "hard")).toEqual(tower(7));
      // 14 rooms make a challenge: room 15 is like the Tower's battle 8.
      expect(pike(14, "single")).toEqual(tower(8));
      expect(pike(14, "hard")).toEqual(tower(14));
    });

    it("Pyramid floors 6 and 7 are harder", () => {
      const pyramid = (floorsCleared: number, floor: number) =>
        ids(
          getPyramidTrainerSets(db, { floorsCleared, floor, levelMode: "50" })
            .trainers,
        );
      expect(pyramid(0, 1)).toEqual(tower(1));
      expect(pyramid(0, 6)).toEqual(tower(7));
      expect(pyramid(0, 7)).toEqual(tower(8));
    });

    it("comes with the sets those trainers use", () => {
      const { trainers, sets } = getPikeTrainerSets(db, {
        roomsCleared: 0,
        room: "single",
        levelMode: "50",
      });
      expect(sets.length).toBeGreaterThan(0);
      const allowed = new Set(ids(trainers));
      expect(sets.every((s) => s.trainerIds.every((t) => allowed.has(t)))).toBe(
        true,
      );
      // Same as the Tower's first battle.
      expect(sets.map((s) => s.id)).toEqual(
        getPossibleSets(db, { battle: 1, levelMode: "50" }).map((s) => s.id),
      );
    });
  });
});
