import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { encountersForEvs } from "@/lib/ev-spots";

import { getEvTrainingSpots } from "./ev-queries";
import * as schema from "./schema";
import { GAMES, STATS } from "./schema";

const DB_PATH = path.resolve("assets/db/gen3.db");

describe.skipIf(!existsSync(DB_PATH))("ev-queries", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  it("never includes Safari Zone spots (you can't battle for EVs there)", () => {
    for (const game of GAMES) {
      for (const stat of STATS) {
        const spots = getEvTrainingSpots(db, game, stat);
        expect(
          spots.some(
            (s) =>
              s.mapSection === "MAPSEC_SAFARI_ZONE" ||
              s.mapSection === "MAPSEC_KANTO_SAFARI_ZONE",
          ),
        ).toBe(false);
      }
    }
  });

  it("ranks classic Emerald EV spots accurately", () => {
    // HP: Petalburg City Surfing = 100% Marill (+2 HP) -> 2.00 EVs/enc
    const hp = getEvTrainingSpots(db, "emerald", "hp");
    expect(hp[0]).toMatchObject({
      name: "Petalburg City",
      method: "surf",
      expectedEvs: 2,
      pureChance: 100,
      isPure: true,
    });
    // Rusturf Tunnel Walking = 100% Whismur (+1 HP)
    const hpGrass = getEvTrainingSpots(db, "emerald", "hp", {
      method: "grass",
    });
    expect(hpGrass.some((s) => s.name === "Rusturf Tunnel" && s.isPure)).toBe(
      true,
    );

    // Attack Walking: Mt. Pyre interior floors collapse into Mt. Pyre (100% Shuppet, +1 Atk)
    const atkGrass = getEvTrainingSpots(db, "emerald", "attack", {
      method: "grass",
    });
    expect(atkGrass[0]).toMatchObject({
      name: "Mt. Pyre",
      expectedEvs: 1,
      isPure: true,
    });
    expect(atkGrass[0]!.roomCount).toBeGreaterThan(1);

    // Defense Walking: Magma Hideout rooms collapse into one entry (1.45 Def/enc)
    const defGrass = getEvTrainingSpots(db, "emerald", "defense", {
      method: "grass",
    });
    expect(defGrass[0]).toMatchObject({
      name: "Magma Hideout",
      expectedEvs: 1.45,
      isPure: true,
    });
    expect(defGrass[0]!.roomCount).toBeGreaterThan(1);

    // Speed Surfing: Victory Road B2F = 100% Golbat (+2 Spe)
    const spe = getEvTrainingSpots(db, "emerald", "speed");
    expect(spe[0]).toMatchObject({
      name: "Victory Road B2F",
      method: "surf",
      expectedEvs: 2,
      isPure: true,
    });
  });

  it("ranks classic FireRed EV spots accurately", () => {
    // Speed Walking: Diglett's Cave = 95% Diglett (+1) + 5% Dugtrio (+2) = 1.05
    const speGrass = getEvTrainingSpots(db, "firered", "speed", {
      method: "grass",
    });
    expect(speGrass[0]).toMatchObject({
      method: "grass",
      expectedEvs: 1.05,
      isPure: true,
    });
    expect(speGrass[0]!.name).toContain("Diglett");

    // Attack Walking: Mt. Moon B1F = 100% Paras (+1 Atk)
    const atkGrass = getEvTrainingSpots(db, "firered", "attack", {
      method: "grass",
    });
    expect(atkGrass[0]).toMatchObject({
      name: "Mt. Moon B1F",
      expectedEvs: 1,
      isPure: true,
    });
  });

  it("respects pureOnly and method filters", () => {
    const pureOnly = getEvTrainingSpots(db, "emerald", "spAttack", {
      pureOnly: true,
    });
    expect(pureOnly.every((s) => s.isPure)).toBe(true);

    const fishing = getEvTrainingSpots(db, "emerald", "attack", {
      method: "fishing",
    });
    expect(fishing.length).toBeGreaterThan(0);
    expect(
      fishing.every((s) =>
        ["old-rod", "good-rod", "super-rod"].includes(s.method),
      ),
    ).toBe(true);
  });

  it("computes encounters needed for 252 EVs with Macho Brace / Pokérus bonuses", () => {
    expect(encountersForEvs(1, 1)).toBe(252);
    expect(encountersForEvs(1, 2)).toBe(126);
    expect(encountersForEvs(1, 4)).toBe(63);
    expect(encountersForEvs(2, 4)).toBe(32);
  });
});
