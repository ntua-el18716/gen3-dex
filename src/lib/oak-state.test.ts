import { describe, expect, it } from "vitest";

import {
  emptyOakState,
  parseOakState,
  resetOakGameInState,
  serializeOakState,
  setOakBatchCaughtInState,
  setOakSyncInState,
  toggleOakCaughtInState,
  updateOakChoicesInState,
} from "./oak-state";

describe("oak-state", () => {
  it("defaults to independent tracking (syncWithDex = false)", () => {
    const s = emptyOakState();
    expect(s.emerald.syncWithDex).toBe(false);
    expect(s.firered.caught).toEqual([]);
  });

  it("toggles, batch-updates, updates choices, resets, and round-trips JSON", () => {
    let s = emptyOakState();
    s = toggleOakCaughtInState(s, "emerald", 258);
    s = toggleOakCaughtInState(s, "emerald", 261);
    s = toggleOakCaughtInState(s, "emerald", 258);
    expect(s.emerald.caught).toEqual([261]);

    s = setOakBatchCaughtInState(s, "emerald", [258, 259, 260], true);
    expect(s.emerald.caught).toEqual([258, 259, 260, 261]);

    s = updateOakChoicesInState(s, "emerald", {
      starter: "fire",
      fossil: "second",
      latis: "latias",
    });
    s = setOakSyncInState(s, "firered", true);

    const parsed = parseOakState(serializeOakState(s));
    expect(parsed.emerald.caught).toEqual([258, 259, 260, 261]);
    expect(parsed.emerald.choices.starter).toBe("fire");
    expect(parsed.emerald.choices.fossil).toBe("second");
    expect(parsed.emerald.choices.latis).toBe("latias");
    expect(parsed.firered.syncWithDex).toBe(true);

    const cleared = resetOakGameInState(parsed, "emerald");
    expect(cleared.emerald.caught).toEqual([]);
    expect(cleared.emerald.choices.starter).toBe("fire");
  });

  it("safely handles invalid JSON or malformed entries", () => {
    expect(parseOakState("bad json")).toEqual(emptyOakState());
    const parsed = parseOakState(
      JSON.stringify({ emerald: { caught: [1, 999, -2, "x", 1] } }),
    );
    expect(parsed.emerald.caught).toEqual([1]);
  });
});
