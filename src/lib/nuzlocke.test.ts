import { describe, expect, it } from "vitest";

import {
  boxedMembers,
  caughtFamilyIds,
  createRun,
  deadMembers,
  evolveEncounter,
  isDupeSpecies,
  moveEncounterPlacement,
  parseNuzlockeState,
  partyMembers,
  serializeNuzlockeState,
  swapEncounterPlacement,
  upsertEncounter,
} from "./nuzlocke";

describe("nuzlocke state logic", () => {
  it("enforces a 6-Pokémon party cap and auto-boxes the 7th catch", () => {
    let run = createRun("Emerald HC", "emerald");
    for (let i = 0; i < 7; i++) {
      run = upsertEncounter(run, {
        locationId: i,
        locationName: i === 0 ? "Starter" : `Route ${100 + i}`,
        status: "caught",
        pokemonId: 252 + i,
        nickname: `Mon ${i}`,
        placement: "party",
        shiny: false,
      });
    }
    expect(partyMembers(run)).toHaveLength(6);
    expect(boxedMembers(run)).toHaveLength(1);
    expect(boxedMembers(run)[0]!.nickname).toBe("Mon 6");

    // Swap boxed Mon 6 into party in place of Mon 0
    run = swapEncounterPlacement(run, 6, 0);
    expect(partyMembers(run)).toHaveLength(6);
    expect(partyMembers(run).some((m) => m.locationId === 6)).toBe(true);
    expect(boxedMembers(run).map((m) => m.locationId)).toEqual([0]);
  });

  it("moves Pokémon between party, box and graveyard and evolves in place", () => {
    let run = createRun("Emerald HC", "emerald");
    run = upsertEncounter(run, {
      locationId: 0,
      locationName: "Starter",
      status: "caught",
      pokemonId: 252,
      nickname: "Twiggy",
      placement: "party",
      shiny: false,
    });

    run = evolveEncounter(run, 0, 253);
    expect(partyMembers(run)[0]!.pokemonId).toBe(253);
    expect(partyMembers(run)[0]!.nickname).toBe("Twiggy");

    run = moveEncounterPlacement(run, 0, "dead", "Wattson's Magneton");
    expect(partyMembers(run)).toHaveLength(0);
    expect(deadMembers(run)).toHaveLength(1);
    expect(deadMembers(run)[0]!.causeOfDeath).toBe("Wattson's Magneton");

    // Revive back to box clears causeOfDeath
    run = moveEncounterPlacement(run, 0, "box");
    expect(deadMembers(run)).toHaveLength(0);
    expect(boxedMembers(run)[0]!.causeOfDeath).toBeUndefined();
  });

  it("detects Dupes Clause across an evolution family including dead mons, ignoring missed", () => {
    const familyOf = new Map([
      [261, 261],
      [262, 261],
      [263, 263],
    ]);
    let run = createRun("Emerald HC", "emerald");
    run = upsertEncounter(run, {
      locationId: 1,
      locationName: "Route 101",
      status: "caught",
      pokemonId: 261,
      nickname: "Bitey",
      placement: "dead",
      shiny: false,
    });
    run = upsertEncounter(run, {
      locationId: 2,
      locationName: "Route 102",
      status: "missed",
      pokemonId: 263,
      nickname: "",
      placement: "box",
      shiny: false,
    });

    const caught = caughtFamilyIds(run, familyOf);
    expect(isDupeSpecies(261, caught, familyOf)).toBe(true);
    expect(isDupeSpecies(262, caught, familyOf)).toBe(true);
    expect(isDupeSpecies(263, caught, familyOf)).toBe(false);
  });

  it("round-trips state cleanly through JSON", () => {
    const run = createRun("FireRed #1", "firered");
    const serialized = serializeNuzlockeState({
      runs: [run],
      activeRunId: run.id,
    });
    const parsed = parseNuzlockeState(serialized);
    expect(parsed.runs).toHaveLength(1);
    expect(parsed.activeRunId).toBe(run.id);
    expect(parsed.runs[0]!.game).toBe("firered");
  });
});
