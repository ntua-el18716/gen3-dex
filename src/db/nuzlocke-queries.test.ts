import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  getBossLevelCaps,
  getEvolutionGraph,
  getLevelCaps,
  getNuzlockeLocations,
} from "./nuzlocke-queries";
import type { Db } from "./queries";
import * as schema from "./schema";

let sqlite: Database.Database;
let db: Db;

beforeAll(() => {
  sqlite = new Database(path.resolve("assets/db/gen3.db"), { readonly: true });
  db = drizzle(sqlite, { schema });
});

afterAll(() => {
  sqlite.close();
});

describe("nuzlocke-queries", () => {
  it("groups multi-stage and branching evolution lines into single families", () => {
    const { familyOf, evolutionsOf } = getEvolutionGraph(db);

    // Poochyena (261) & Mightyena (262) share a family
    expect(familyOf.get(261)).toBe(familyOf.get(262));

    // Eevee (133) & all Gen 3 Eeveelutions (134, 135, 136, 196, 197) share a family
    for (const id of [134, 135, 136, 196, 197]) {
      expect(familyOf.get(id)).toBe(familyOf.get(133));
    }

    // Wurmple (265) branches into Silcoon/Beautifly & Cascoon/Dustox — all one family
    for (const id of [266, 267, 268, 269]) {
      expect(familyOf.get(id)).toBe(familyOf.get(265));
    }

    // Direct evolutions for Treecko (252) -> Grovyle (253)
    expect(evolutionsOf.get(252)).toEqual([{ id: 253, name: "Grovyle" }]);
  });

  it("computes exact Hardcore level caps from gen3.db for Emerald and FireRed", () => {
    const emerald = getLevelCaps(db, "emerald");
    // 8 Gyms + Elite Four (Drake 55) + Champion (Wallace 58)
    expect(emerald.map((c) => c.levelCap)).toEqual([
      15, 19, 24, 29, 31, 33, 42, 46, 55, 58,
    ]);
    expect(emerald[0]!.leaderName).toBe("Roxanne");
    expect(emerald[7]!.leaderName).toBe("Juan");

    const firered = getLevelCaps(db, "firered");
    expect(firered.slice(0, 8).map((c) => c.levelCap)).toEqual([
      14, 21, 24, 29, 43, 43, 47, 50,
    ]);
    expect(firered[0]!.leaderName).toBe("Brock");
  });

  it("lists Starter first followed by real game locations with species pools", () => {
    const emeraldLocs = getNuzlockeLocations(db, "emerald");
    expect(emeraldLocs[0]).toEqual({
      id: 0,
      name: "Starter",
      kind: "starter",
      mapSection: null,
      pokemonIds: [252, 255, 258],
    });
    expect(emeraldLocs.length).toBeGreaterThan(30);

    const route101 = emeraldLocs.find((l) => l.name === "Route 101");
    expect(route101).toBeDefined();
    expect(route101!.mapSection).toBe("MAPSEC_ROUTE_101");
    expect(route101!.pokemonIds).toContain(261); // Poochyena
  });

  it("extracts sorted Rival and Evil Team Boss level caps from gen3.db", () => {
    const emeraldBosses = getBossLevelCaps(db, "emerald");
    expect(emeraldBosses.length).toBeGreaterThan(5);
    expect(emeraldBosses.some((b) => b.kind === "rival")).toBe(true);
    expect(emeraldBosses.some((b) => b.kind === "boss")).toBe(true);
    for (let i = 1; i < emeraldBosses.length; i++) {
      expect(emeraldBosses[i]!.levelCap).toBeGreaterThanOrEqual(
        emeraldBosses[i - 1]!.levelCap,
      );
    }
  });
});
