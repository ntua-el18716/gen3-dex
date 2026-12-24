import { describe, expect, it } from "vitest";

import {
  battleChanges,
  catchRateNote,
  groupByFirstPlace,
  matchesShadow,
} from "./shadow";

const battle = (n: number, item: string | null, ...moves: string[]) => ({
  battle: n,
  item,
  moves: moves.map((name) => ({ name })),
});

describe("battleChanges", () => {
  it("is empty when every battle is the same", () => {
    expect(
      battleChanges([battle(1, null, "Surf"), battle(2, null, "Surf")]),
    ).toEqual([]);
    expect(battleChanges([])).toEqual([]);
  });

  it("names a changed move and a missing item", () => {
    expect(
      battleChanges([
        battle(1, "Poison Barb", "Leer", "Surf"),
        battle(2, null, "Leer", "Surf"),
        battle(3, "Poison Barb", "Leer", "Hydro Pump"),
      ]),
    ).toEqual([
      "Battle 2: holds nothing",
      "Battle 3: knows Hydro Pump instead of Surf",
    ]);
  });
});

describe("catchRateNote", () => {
  it("compares with the species' own rate", () => {
    expect(catchRateNote(15, 3)).toBe("Easier than usual (3)");
    expect(catchRateNote(10, 45)).toBe("Harder than usual (45)");
    expect(catchRateNote(45, 45)).toBe("Same as usual");
  });
});

describe("the list", () => {
  const listed = (name: string, trainerName: string, ...places: string[]) => ({
    name,
    trainerClass: "Cipher Peon",
    trainerName,
    places,
  });
  const yanma = listed("Yanma", "Nore", "Pyrite Building", "Snagem Hideout");
  const makuhita = listed("Makuhita", "Trudly", "Phenac City (Mayor's house)");
  const bayleef = listed("Bayleef", "Verde", "Phenac City");

  it("is searched by Pokémon, trainer or any place", () => {
    for (const q of ["yan", " NORE ", "peon nore", "snagem", ""])
      expect(matchesShadow(yanma, q), q).toBe(true);
    expect(matchesShadow(yanma, "phenac")).toBe(false);
  });

  it("groups by first place, keeping a building with its town", () => {
    expect(groupByFirstPlace([makuhita, yanma, bayleef])).toEqual([
      { title: "Phenac City", data: [makuhita, bayleef] },
      { title: "Pyrite Building", data: [yanma] },
    ]);
  });
});
