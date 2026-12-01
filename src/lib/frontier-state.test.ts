import { describe, expect, it } from "vitest";

import {
  EMPTY_FRONTIER_SESSION,
  parseFrontierSession,
  serializeFrontierSession,
} from "./frontier-state";

describe("frontier session state", () => {
  it("falls back to defaults on null or invalid JSON", () => {
    expect(parseFrontierSession(null)).toEqual(EMPTY_FRONTIER_SESSION);
    expect(parseFrontierSession("{bad json")).toEqual(EMPTY_FRONTIER_SESSION);
  });

  it("round-trips valid session state", () => {
    const state = {
      ...EMPTY_FRONTIER_SESSION,
      levelMode: "open" as const,
      partyLevel: 72,
      towerWins: 42,
      facilities: {
        ...EMPTY_FRONTIER_SESSION.facilities,
        tower: {
          battle: 35,
          streak: 0,
          cleared: 0,
          floor: 1,
          encounter: "wild" as const,
        },
        pyramid: {
          battle: 1,
          streak: 0,
          cleared: 21,
          floor: 6,
          encounter: "single" as const,
        },
      },
    };
    expect(parseFrontierSession(serializeFrontierSession(state))).toEqual(
      state,
    );
  });

  it("clamps out-of-range values and invalid encounter modes", () => {
    const parsed = parseFrontierSession(
      JSON.stringify({
        levelMode: "invalid",
        partyLevel: 200,
        towerWins: -5,
        facilities: {
          tower: { battle: 0, floor: 99, encounter: "bogus" },
        },
      }),
    );
    expect(parsed.levelMode).toBe("50");
    expect(parsed.partyLevel).toBe(100);
    expect(parsed.towerWins).toBe(0);
    expect(parsed.facilities.tower).toEqual({
      battle: 1,
      streak: 0,
      cleared: 0,
      floor: 7,
      encounter: "wild",
    });
  });
});
