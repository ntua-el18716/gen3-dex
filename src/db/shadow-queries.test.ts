import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { battleChanges } from "@/lib/shadow";

import * as schema from "./schema";
import { getShadowPokemon, listShadowPokemon } from "./shadow-queries";

const DB_PATH = path.resolve("assets/db/gen3.db");

describe.skipIf(!existsSync(DB_PATH))("Shadow Pokémon", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  const list = listShadowPokemon(db, "colosseum");
  const detail = (name: string) => {
    const found = list.find((s) => s.name === name);
    return found && getShadowPokemon(db, found.id);
  };

  it("lists Colosseum's 48, once each, in story order", () => {
    expect(list).toHaveLength(48);
    expect(new Set(list.map((s) => s.pokemonId)).size).toBe(48);
    expect(list[0]).toMatchObject({
      name: "Makuhita",
      level: 30,
      heartGauge: 3000,
      catchRate: 255,
      trainerName: "Trudly",
      places: ["Phenac City (Mayor's house)"],
    });
  });

  it("has a trainer, a place and four moves for every battle", () => {
    for (const { id, name } of list) {
      const shadow = getShadowPokemon(db, id)!;
      expect(
        shadow.places.every((p) => p.length > 0),
        name,
      ).toBe(true);
      expect(shadow.battles.length, name).toBeGreaterThan(0);
      for (const [i, b] of shadow.battles.entries()) {
        expect(b.battle, name).toBe(i + 1);
        expect(b.trainerName, name).not.toBe("");
        expect(b.trainerClass, name).not.toBe("");
        expect(b.moves, name).toHaveLength(4);
      }
    }
  });

  it("knows what changes in later battles", () => {
    expect(battleChanges(detail("Suicune")!.battles)).toEqual([
      "Battle 3: knows Hydro Pump instead of Surf",
    ]);
    expect(battleChanges(detail("Qwilfish")!.battles)).toEqual([
      "Battle 2: holds nothing",
    ]);
    const changing = list
      .filter((s) => battleChanges(getShadowPokemon(db, s.id)!.battles).length)
      .map((s) => s.name);
    expect(changing).toEqual(["Qwilfish", "Suicune"]);
  });

  it("returns undefined for an unknown id", () => {
    expect(getShadowPokemon(db, 9999)).toBeUndefined();
  });
});
