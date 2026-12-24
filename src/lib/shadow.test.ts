import { describe, expect, it } from "vitest";

import { battleChanges, catchRateNote } from "./shadow";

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
