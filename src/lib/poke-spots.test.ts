import Database from "better-sqlite3";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { POKE_SPOT_SPECIES, POKE_SPOTS, pokeSpotSource } from "./poke-spots";

describe("Poké Spots", () => {
  const sqlite = new Database(path.resolve("assets/db/gen3.db"), {
    readonly: true,
  });
  afterAll(() => sqlite.close());
  const nameOf = (id: number) =>
    sqlite.prepare("SELECT name FROM pokemon WHERE id = ?").pluck().get(id);

  it("have the right species behind their numbers", () => {
    expect(
      POKE_SPOTS.map((s) => s.wild.map((w) => nameOf(w.pokemonId))),
    ).toEqual([
      ["Sandshrew", "Gligar", "Trapinch"],
      ["Hoppip", "Phanpy", "Surskit"],
      ["Zubat", "Aron", "Wooper"],
    ]);
    expect(
      POKE_SPOTS.map((s) => [nameOf(s.trade.wantsId), nameOf(s.trade.givesId)]),
    ).toEqual([
      ["Trapinch", "Meditite"],
      ["Surskit", "Shuckle"],
      ["Wooper", "Larvitar"],
    ]);
  });

  it("add up to 100%, and Duking wants the rarest", () => {
    for (const { name, wild, trade } of POKE_SPOTS) {
      expect(
        wild.reduce((n, w) => n + w.rate, 0),
        name,
      ).toBe(100);
      const rarest = [...wild].sort((a, b) => a.rate - b.rate)[0]!;
      expect(trade.wantsId, name).toBe(rarest.pokemonId);
    }
    expect(POKE_SPOT_SPECIES).toHaveLength(12);
  });

  it("name moves that exist", () => {
    const moves = new Set(
      sqlite.prepare("SELECT name FROM move").pluck().all() as string[],
    );
    for (const m of POKE_SPOTS.flatMap((s) => s.trade.moves))
      expect(moves.has(m), m).toBe(true);
  });

  it("say how to get a species", () => {
    expect(pokeSpotSource(207)).toEqual({
      place: "Rock Poké Spot",
      detail: "Lv 10–20 · 35%",
    });
    expect(pokeSpotSource(246)?.place).toContain("Duking");
    expect(pokeSpotSource(25)).toBeNull();
  });
});
