import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { battleChanges } from "@/lib/shadow";

import * as schema from "./schema";
import {
  getShadowPokemon,
  getShadowsOf,
  listShadowPokemon,
  withEvolutions,
} from "./shadow-queries";

const DB_PATH = path.resolve("assets/db/gen3.db");

describe.skipIf(!existsSync(DB_PATH))("Shadow Pokémon", () => {
  const sqlite = new Database(DB_PATH, { readonly: true });
  const db = drizzle(sqlite, { schema });
  afterAll(() => sqlite.close());

  const list = listShadowPokemon(db, "colosseum");
  const xd = listShadowPokemon(db, "xd");
  const detail = (name: string, from = list) => {
    const found = from.find((s) => s.name === name);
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

  it("lists XD's 83, once each, in the order of their trainers", () => {
    expect(xd).toHaveLength(83);
    expect(new Set(xd.map((s) => s.pokemonId)).size).toBe(83);
    const at = (name: string) => xd.findIndex((s) => s.name === name);
    expect(at("Teddiursa")).toBeLessThan(at("Houndour"));
    // Vulpix is second in the disc's table, but comes after the Cipher Lab.
    expect(at("Shroomish")).toBeLessThan(at("Vulpix"));
    expect(xd.at(-1)?.name).toBe("Dragonite");
  });

  it("keeps the two games' Makuhita apart", () => {
    expect(detail("Makuhita")).toMatchObject({
      game: "colosseum",
      level: 30,
      battleLevel: 30,
      shadowMoves: ["Shadow Rush"],
    });
    expect(detail("Makuhita", xd)).toMatchObject({
      game: "xd",
      level: 18,
      battleLevel: 21,
      heartGauge: 2000,
      catchRate: 180,
      shadowMoves: ["Shadow Blitz", "Shadow Shed"],
      places: ["ONBS"],
    });
  });

  it("gives XD's Pokémon 2-4 Shadow moves, Colosseum's only Shadow Rush", () => {
    for (const s of xd) {
      expect(s.shadowMoves.length, s.name).toBeGreaterThanOrEqual(2);
      expect(s.shadowMoves.length, s.name).toBeLessThanOrEqual(4);
      for (const m of s.shadowMoves) expect(m, s.name).toMatch(/^Shadow \w+$/);
    }
    expect(new Set(list.flatMap((s) => s.shadowMoves))).toEqual(
      new Set(["Shadow Rush"]),
    );
  });

  it("has Togepi as XD's only gift, at the story deck's Lv 25", () => {
    const gifts = [...list, ...xd].filter((s) => s.battleLevel === null);
    expect(gifts).toMatchObject([
      { game: "xd", name: "Togepi", level: 25, trainerName: "Hordel" },
    ]);
  });

  it("follows the disc for Tauros, and skips Zangoose's scene", () => {
    expect(detail("Tauros", xd)).toMatchObject({ level: 46, battleLevel: 47 });
    expect(detail("Zangoose", xd)?.battles).toHaveLength(1);
    expect(detail("Spheal", xd)?.battles).toHaveLength(3);
  });

  it("has a trainer, a place and four moves for every battle", () => {
    for (const { id, name } of [...list, ...xd]) {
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
    for (const { id, name } of xd)
      expect(battleChanges(getShadowPokemon(db, id)!.battles), name).toEqual(
        [],
      );
  });

  it("finds the games in which a species is a Shadow Pokémon", () => {
    const games = (id: number) => getShadowsOf(db, id).map((s) => s.game);
    expect(games(296)).toEqual(["colosseum", "xd"]); // Makuhita
    expect(games(249)).toEqual(["xd"]); // Lugia
    expect(games(1)).toEqual([]);
  });

  it("adds every later stage of a species", () => {
    expect([...withEvolutions(db, [246])]).toEqual([246, 247, 248]);
    expect(withEvolutions(db, [133]).size).toBe(6); // Eevee and its five
    expect([...withEvolutions(db, [249])]).toEqual([249]);
  });

  it("returns undefined for an unknown id", () => {
    expect(getShadowPokemon(db, 9999)).toBeUndefined();
  });
});
