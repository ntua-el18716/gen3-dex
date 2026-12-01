import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { getItemIdsByKeys } from "@/db/reference-queries";
import * as schema from "@/db/schema";

import {
  beautyPerBlock,
  BLENDER_PRESETS,
  calcPokeblockFeel,
  calcPokeblockLevel,
  DRY_BERRIES,
  MILOTIC_BEAUTY_TARGET,
  natureDryPreference,
  simulateFeebasPlan,
} from "./milotic";

describe("Feebas → Milotic Beauty & Pokéblock math", () => {
  it("maps Sp. Atk natures to Gen 3 Dry flavor preference", () => {
    expect(
      natureDryPreference({
        increasedStat: "spAttack",
        decreasedStat: "attack",
      }),
    ).toBe("likes");
    expect(
      natureDryPreference({
        increasedStat: "attack",
        decreasedStat: "spAttack",
      }),
    ).toBe("dislikes");
    expect(
      natureDryPreference({ increasedStat: "speed", decreasedStat: "attack" }),
    ).toBe("neutral");
    expect(
      natureDryPreference({ increasedStat: null, decreasedStat: null }),
    ).toBe("neutral");
  });

  it("computes Gen 3 Pokéblock Feel and RPM-scaled Level", () => {
    // 4 berries of smoothness 25 each -> floor(100 / 4) - 4 = 21
    expect(calcPokeblockFeel([25, 25, 25, 25])).toBe(21);
    // Pamtre (70) + 3×25 -> floor(145 / 4) - 4 = 36 - 4 = 32
    expect(calcPokeblockFeel([70, 25, 25, 25])).toBe(32);

    expect(calcPokeblockLevel(20, 0)).toBe(20);
    expect(calcPokeblockLevel(20, 100)).toBe(26);
    expect(beautyPerBlock(20, "likes")).toBe(22);
    expect(beautyPerBlock(20, "neutral")).toBe(20);
    expect(beautyPerBlock(20, "dislikes")).toBe(18);
  });

  it("confirms Pamtre, Cornn, Wiki, Kelpsy, and Hondew evolve Feebas on all natures at Lilycove", () => {
    const standard = BLENDER_PRESETS.find((p) => p.id === "lilycove-85")!;
    const reliable = DRY_BERRIES.filter((b) => b.tier !== "budget");
    expect(reliable.map((b) => b.name)).toEqual([
      "Pamtre Berry",
      "Cornn Berry",
      "Wiki Berry",
      "Kelpsy Berry",
      "Hondew Berry",
    ]);

    for (const berry of reliable) {
      for (const pref of ["likes", "neutral", "dislikes"] as const) {
        const plan = simulateFeebasPlan(berry, standard, pref);
        expect(plan.evolves).toBe(true);
        expect(plan.blocksToEvolve).not.toBeNull();
        expect(plan.maxBeauty).toBeGreaterThanOrEqual(MILOTIC_BEAUTY_TARGET);
      }
    }
  });

  it("warns that Chesto fails on neutral/disliking natures at standard Lilycove RPM", () => {
    const standard = BLENDER_PRESETS.find((p) => p.id === "lilycove-85")!;
    const chesto = DRY_BERRIES.find((b) => b.itemKey === "ITEM_CHESTO_BERRY")!;
    const neutralPlan = simulateFeebasPlan(chesto, standard, "neutral");
    expect(neutralPlan.evolves).toBe(false);
    expect(neutralPlan.maxBeauty).toBeLessThan(MILOTIC_BEAUTY_TARGET);

    // Emerald Blend Master rescues even a Dry-disliking Chesto Feebas!
    const master = BLENDER_PRESETS.find((p) => p.id === "blend-master")!;
    const masterPlan = simulateFeebasPlan(chesto, master, "dislikes");
    expect(masterPlan.evolves).toBe(true);
  });

  it("resolves every listed Dry berry key to a real item in gen3.db", () => {
    const sqlite = new Database(path.resolve("assets/db/gen3.db"), {
      readonly: true,
    });
    try {
      const db = drizzle(sqlite, { schema });
      const ids = getItemIdsByKeys(
        db,
        DRY_BERRIES.map((b) => b.itemKey),
      );
      expect(ids.size).toBe(DRY_BERRIES.length);
      for (const berry of DRY_BERRIES) {
        expect(ids.get(berry.itemKey)).toBeGreaterThan(0);
      }
    } finally {
      sqlite.close();
    }
  });
});
