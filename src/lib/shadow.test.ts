import { describe, expect, it } from "vitest";

import {
  alwaysCaught,
  battleChanges,
  battleLevelText,
  catchRateNote,
  groupByFirstPlace,
  laterBattles,
  matchesShadow,
  shadowMovesNote,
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

describe("alwaysCaught", () => {
  it("is only Colosseum's tutorial Makuhita", () => {
    const makuhita = { name: "Makuhita" };
    expect(alwaysCaught({ ...makuhita, game: "colosseum" })).toBe(true);
    expect(alwaysCaught({ ...makuhita, game: "xd" })).toBe(false);
  });
});

describe("battleLevelText", () => {
  it("gives both levels, or says they're the same", () => {
    expect(battleLevelText(21, 18)).toBe("Lv 21, then Lv 18 once caught");
    expect(battleLevelText(11, 11)).toBe("Lv 11, the same once caught");
  });
});

describe("shadowMovesNote", () => {
  const moves = ["Dig", "Surf", "Bite", "Roar"].map((name) => ({ name }));

  it("names the move that a single Shadow move replaces", () => {
    expect(shadowMovesNote(["Shadow Rush"], moves)).toBe(
      "Until it’s purified, Shadow Rush takes the place of Dig.",
    );
  });

  it("counts the moves that several replace", () => {
    const note = (n: number) =>
      shadowMovesNote(Array<string>(n).fill("Shadow Mist"), moves);
    expect(note(2)).toContain("its first two usual moves");
    expect(note(3)).toContain("its first three usual moves");
    expect(note(4)).toContain("all its usual moves");
  });
});

describe("laterBattles", () => {
  const by = (n: number) =>
    Array.from({ length: n }, () => ({ trainerName: "Blusix" }));

  it("lists the other places", () => {
    expect(laterBattles(["ONBS", "The Under", "Mt. Battle"], by(3))).toBe(
      "The Under, Mt. Battle",
    );
  });

  it("counts later battles when their place isn't listed", () => {
    expect(laterBattles(["Cipher Lab"], by(3))).toBe(
      "Blusix has it in 2 later battles",
    );
    expect(laterBattles(["Cipher Lab"], by(2))).toBe(
      "Blusix has it in 1 later battle",
    );
    expect(laterBattles(["Cipher Lab"], by(1))).toBeNull();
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
