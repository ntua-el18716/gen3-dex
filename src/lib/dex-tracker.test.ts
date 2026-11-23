import { describe, expect, it } from "vitest";

import {
  dexProgress,
  emptyDexTracker,
  livingDexSets,
  parseDexTracker,
  serializeDexTracker,
  toggleCaughtInState,
  toggleShinyInState,
} from "./dex-tracker";

describe("dex-tracker", () => {
  it("toggles caught and enforces shiny ⊆ caught", () => {
    let state = emptyDexTracker();
    // Marking shiny also marks caught
    state = toggleShinyInState(state, "emerald", 25);
    expect(state.emerald.caught).toEqual([25]);
    expect(state.emerald.shiny).toEqual([25]);

    // Unmarking shiny keeps caught
    state = toggleShinyInState(state, "emerald", 25);
    expect(state.emerald.caught).toEqual([25]);
    expect(state.emerald.shiny).toEqual([]);

    // Re-marking shiny then unmarking caught clears both
    state = toggleShinyInState(state, "emerald", 25);
    state = toggleCaughtInState(state, "emerald", 25);
    expect(state.emerald.caught).toEqual([]);
    expect(state.emerald.shiny).toEqual([]);
  });

  it("unions progress across all games for Living Dex mode", () => {
    let state = emptyDexTracker();
    state = toggleCaughtInState(state, "emerald", 252);
    state = toggleShinyInState(state, "firered", 6);
    state = toggleCaughtInState(state, "ruby", 6);

    const living = livingDexSets(state);
    expect([...living.caught].sort((a, b) => a - b)).toEqual([6, 252]);
    expect([...living.shiny]).toEqual([6]);

    const prog = dexProgress(living.caught, living.shiny, [1, 6, 252, 386]);
    expect(prog).toEqual({ caught: 2, shiny: 1, total: 4, percent: 50 });
  });

  it("round-trips through JSON and ignores malformed data", () => {
    let state = emptyDexTracker();
    state = toggleCaughtInState(state, "emerald", 1);
    state = toggleShinyInState(state, "leafgreen", 150);

    const reloaded = parseDexTracker(serializeDexTracker(state));
    expect(reloaded).toEqual(state);

    expect(parseDexTracker("not json")).toEqual(emptyDexTracker());
    expect(parseDexTracker(null)).toEqual(emptyDexTracker());

    const repaired = parseDexTracker(
      JSON.stringify({
        version: 1,
        games: { emerald: { caught: [999, -1, 1], shiny: [25, 25] } },
      }),
    );
    expect(repaired.emerald.caught).toEqual([1, 25]);
    expect(repaired.emerald.shiny).toEqual([25]);
  });
});
