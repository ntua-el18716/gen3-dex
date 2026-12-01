import { describe, expect, it } from "vitest";

import {
  filterReferenceItems,
  filterReferenceMoves,
  type ReferenceItemRow,
  type ReferenceMoveRow,
} from "./reference-filter";

describe("filterReferenceMoves", () => {
  const moves: ReferenceMoveRow[] = [
    { id: 1, name: "Earthquake", type: "ground", power: 100, machine: "TM26" },
    { id: 2, name: "Shadow Ball", type: "ghost", power: 80, machine: "TM30" },
    { id: 3, name: "Crunch", type: "dark", power: 80, machine: null },
    { id: 4, name: "Toxic", type: "poison", power: 0, machine: "TM06" },
    { id: 5, name: "Surf", type: "water", power: 95, machine: "HM03" },
  ];

  it("filters by Gen 3 physical/special/status split and TM/HM flag", () => {
    // Shadow Ball is Physical in Gen 3; Crunch is Special.
    expect(
      filterReferenceMoves(moves, {
        query: "",
        type: "all",
        category: "physical",
      }).map((m) => m.name),
    ).toEqual(["Earthquake", "Shadow Ball"]);

    expect(
      filterReferenceMoves(moves, {
        query: "",
        type: "all",
        category: "special",
      }).map((m) => m.name),
    ).toEqual(["Crunch", "Surf"]);

    expect(
      filterReferenceMoves(moves, {
        query: "",
        type: "all",
        category: "status",
      }).map((m) => m.name),
    ).toEqual(["Toxic"]);

    expect(
      filterReferenceMoves(moves, {
        query: "",
        type: "all",
        category: "tm",
      }).map((m) => m.name),
    ).toEqual(["Earthquake", "Shadow Ball", "Toxic", "Surf"]);
  });

  it("filters by type and matches both move name and TM/HM label", () => {
    expect(
      filterReferenceMoves(moves, {
        query: "tm26",
        type: "all",
        category: "all",
      }).map((m) => m.name),
    ).toEqual(["Earthquake"]);

    expect(
      filterReferenceMoves(moves, {
        query: "",
        type: "water",
        category: "special",
      }).map((m) => m.name),
    ).toEqual(["Surf"]);
  });
});

describe("filterReferenceItems", () => {
  const items: ReferenceItemRow[] = [
    {
      id: 1,
      name: "Leftovers",
      pocket: "items",
      holdEffect: "HOLD_EFFECT_LEFTOVERS",
      teaches: null,
    },
    {
      id: 2,
      name: "Hyper Potion",
      pocket: "items",
      holdEffect: null,
      teaches: null,
    },
    {
      id: 3,
      name: "Lum Berry",
      pocket: "berries",
      holdEffect: "HOLD_EFFECT_CURE_STATUS",
      teaches: null,
    },
    {
      id: 4,
      name: "Ultra Ball",
      pocket: "poke-balls",
      holdEffect: null,
      teaches: null,
    },
    {
      id: 5,
      name: "TM26",
      pocket: "tms-hms",
      holdEffect: null,
      teaches: "Earthquake",
    },
  ];

  it("separates non-berry hold items from consumables and berries", () => {
    expect(
      filterReferenceItems(items, { query: "", pocket: "hold" }).map(
        (i) => i.name,
      ),
    ).toEqual(["Leftovers"]);

    expect(
      filterReferenceItems(items, { query: "", pocket: "berries" }).map(
        (i) => i.name,
      ),
    ).toEqual(["Lum Berry"]);
  });

  it("matches TM/HM items by the move they teach", () => {
    expect(
      filterReferenceItems(items, { query: "earthquake", pocket: "all" }).map(
        (i) => i.name,
      ),
    ).toEqual(["TM26"]);
  });
});
