import { describe, expect, it } from "vitest";

import type { PokedexEntryRow } from "@/db/queries";

import {
  activeFilterCount,
  applyPokedexFilter,
  DEFAULT_POKEDEX_FILTER,
  toggleFilterType,
} from "./pokedex-filter";

const SAMPLE: PokedexEntryRow[] = [
  {
    id: 1,
    name: "Bulbasaur",
    type1: "grass",
    type2: "poison",
    hoennDexNumber: null,
    hp: 45,
    attack: 49,
    defense: 49,
    spAttack: 65,
    spDefense: 65,
    speed: 45,
    bst: 318,
    eggGroup1: "monster",
    eggGroup2: "grass",
    fullyEvolved: false,
  },
  {
    id: 195,
    name: "Quagsire",
    type1: "water",
    type2: "ground",
    hoennDexNumber: null,
    hp: 95,
    attack: 85,
    defense: 85,
    spAttack: 65,
    spDefense: 65,
    speed: 35,
    bst: 430,
    eggGroup1: "water-1",
    eggGroup2: "field",
    fullyEvolved: true,
  },
  {
    id: 260,
    name: "Swampert",
    type1: "water",
    type2: "ground",
    hoennDexNumber: 9,
    hp: 100,
    attack: 110,
    defense: 90,
    spAttack: 85,
    spDefense: 90,
    speed: 60,
    bst: 535,
    eggGroup1: "monster",
    eggGroup2: "water-1",
    fullyEvolved: true,
  },
  {
    id: 291,
    name: "Ninjask",
    type1: "bug",
    type2: "flying",
    hoennDexNumber: 43,
    hp: 61,
    attack: 90,
    defense: 45,
    spAttack: 50,
    spDefense: 50,
    speed: 160,
    bst: 456,
    eggGroup1: "bug",
    eggGroup2: null,
    fullyEvolved: true,
  },
];

describe("pokedex-filter", () => {
  it("filters by single and dual types", () => {
    const water = applyPokedexFilter(
      SAMPLE,
      { ...DEFAULT_POKEDEX_FILTER, types: ["water"] },
      "national",
    );
    expect(water.map((p) => p.name)).toEqual(["Quagsire", "Swampert"]);

    const waterGround = applyPokedexFilter(
      SAMPLE,
      { ...DEFAULT_POKEDEX_FILTER, types: ["ground", "water"] },
      "national",
    );
    expect(waterGround.map((p) => p.name)).toEqual(["Quagsire", "Swampert"]);
  });

  it("caps selected types at 2 by replacing the oldest pick", () => {
    const one = toggleFilterType([], "water");
    const two = toggleFilterType(one, "ground");
    const replaced = toggleFilterType(two, "grass");
    expect(replaced).toEqual(["ground", "grass"]);
    expect(toggleFilterType(replaced, "ground")).toEqual(["grass"]);
  });

  it("filters by generation, egg group, and fully evolved", () => {
    const gen3Monster = applyPokedexFilter(
      SAMPLE,
      {
        ...DEFAULT_POKEDEX_FILTER,
        generation: 3,
        eggGroup: "monster",
        fullyEvolvedOnly: true,
      },
      "national",
    );
    expect(gen3Monster.map((p) => p.name)).toEqual(["Swampert"]);
  });

  it("sorts by stats, BST, and name", () => {
    const bySpeed = applyPokedexFilter(
      SAMPLE,
      { ...DEFAULT_POKEDEX_FILTER, sort: "speed", sortDir: "desc" },
      "national",
    );
    expect(bySpeed[0]!.name).toBe("Ninjask");
    expect(bySpeed[bySpeed.length - 1]!.name).toBe("Quagsire");

    const byName = applyPokedexFilter(
      SAMPLE,
      { ...DEFAULT_POKEDEX_FILTER, sort: "name", sortDir: "asc" },
      "national",
    );
    expect(byName.map((p) => p.name)).toEqual([
      "Bulbasaur",
      "Ninjask",
      "Quagsire",
      "Swampert",
    ]);
  });

  it("counts active filters accurately", () => {
    expect(activeFilterCount(DEFAULT_POKEDEX_FILTER)).toBe(0);
    expect(
      activeFilterCount({
        types: ["water", "ground"],
        generation: 3,
        eggGroup: "monster",
        fullyEvolvedOnly: true,
        sort: "speed",
        sortDir: "desc",
      }),
    ).toBe(6);
  });
});
