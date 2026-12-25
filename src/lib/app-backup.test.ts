import { describe, expect, it } from "vitest";

import { parseAppBackup, serializeAppBackup } from "./app-backup";
import { emptyDexTracker, toggleShinyInState } from "./dex-tracker";
import { EMPTY_FRONTIER_SYMBOLS } from "./frontier-symbols";
import { createRun, upsertEncounter } from "./nuzlocke";
import { emptyChamber, withSet } from "./purify-chamber";
import { emptyShadowTracker, withShadowStatus } from "./shadow-tracker";
import { newMember, newTeam } from "./teams";

describe("app-backup", () => {
  it("round-trips teams, caught/shiny dex, Nuzlocke runs, and Frontier symbols", () => {
    const team = {
      ...newTeam("t1", 1000, "emerald", "walkthrough"),
      name: "Hoenn Squad",
      members: [newMember(260, 67, 50)],
    };
    const dexTracker = toggleShinyInState(emptyDexTracker(), "emerald", 252);
    const run = upsertEncounter(
      createRun("Emerald HC", "emerald", undefined, 1000),
      {
        locationId: 0,
        locationName: "Starter",
        status: "gift",
        pokemonId: 258,
        nickname: "Kip",
        placement: "party",
        shiny: false,
      },
    );
    const frontierSymbols = {
      ...EMPTY_FRONTIER_SYMBOLS,
      tower: "gold" as const,
      pike: "silver" as const,
    };

    const json = serializeAppBackup({
      teams: [team],
      dexTracker,
      nuzlocke: { runs: [run], activeRunId: run.id },
      frontierSymbols,
      shadowTracker: withShadowStatus(
        emptyShadowTracker(),
        "xd",
        249,
        "purified",
      ),
      purifyChamber: withSet(emptyChamber(), 0, { shadowId: 249 }),
    });
    const restored = parseAppBackup(json);
    expect(restored).not.toBeNull();
    expect(restored!.teams).toHaveLength(1);
    expect(restored!.teams[0]!.name).toBe("Hoenn Squad");
    expect(restored!.dexTracker.emerald.shiny).toEqual([252]);
    expect(restored!.nuzlocke.runs).toHaveLength(1);
    expect(restored!.nuzlocke.runs[0]!.encounters[0]!.nickname).toBe("Kip");
    expect(restored!.frontierSymbols.tower).toBe("gold");
    expect(restored!.frontierSymbols.pike).toBe("silver");
    expect(restored!.shadowTracker?.xd).toEqual({ 249: "purified" });
    expect(restored!.purifyChamber?.[0]?.shadowId).toBe(249);
  });

  it("preserves undefined for omitted breeding fields in older v1 backups", () => {
    const legacy = JSON.stringify({
      app: "gen3-companion",
      version: 1,
      exportedAt: "2026-01-01T00:00:00.000Z",
      teams: [],
      dexTracker: {},
      nuzlocke: { runs: [], activeRunId: null },
      frontierSymbols: {},
    });
    const restored = parseAppBackup(legacy);
    expect(restored).not.toBeNull();
    expect(restored!.breedingGoals).toBeUndefined();
    expect(restored!.savedBreeders).toBeUndefined();
    expect(restored!.shadowTracker).toBeUndefined();
    expect(restored!.purifyChamber).toBeUndefined();
  });

  it("rejects non-backup JSON or garbage text", () => {
    expect(parseAppBackup("not json")).toBeNull();
    expect(parseAppBackup('{"app":"other","version":1}')).toBeNull();
    expect(parseAppBackup("[]")).toBeNull();
  });
});
