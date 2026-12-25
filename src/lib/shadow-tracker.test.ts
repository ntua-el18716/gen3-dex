import { describe, expect, it } from "vitest";

import {
  emptyShadowTracker,
  NEXT_STATUS,
  parseShadowTracker,
  serializeShadowTracker,
  shadowProgress,
  shadowStatus,
  totalShadowsCaught,
  withShadowStatus,
} from "./shadow-tracker";

describe("the Shadow tracker", () => {
  // Makuhita (296) is a Shadow Pokémon in both games.
  const state = withShadowStatus(
    withShadowStatus(emptyShadowTracker(), "colosseum", 296, "purified"),
    "xd",
    216,
    "snagged",
  );

  it("keeps the games apart", () => {
    expect(shadowStatus(state, "colosseum", 296)).toBe("purified");
    expect(shadowStatus(state, "xd", 296)).toBe("missing");
    expect(totalShadowsCaught(state)).toBe(2);
  });

  it("counts purified ones as caught too", () => {
    const both = withShadowStatus(state, "xd", 296, "purified");
    expect(shadowProgress(both, "xd", [216, 296, 249])).toEqual({
      total: 3,
      caught: 2,
      purified: 1,
    });
  });

  it("goes round the three states and forgets missing ones", () => {
    expect(NEXT_STATUS[NEXT_STATUS[NEXT_STATUS.missing]]).toBe("missing");
    expect(withShadowStatus(state, "xd", 216, "missing").xd).toEqual({});
  });

  it("survives saving, and drops malformed data", () => {
    expect(parseShadowTracker(serializeShadowTracker(state))).toEqual(state);
    expect(parseShadowTracker(null)).toEqual(emptyShadowTracker());
    expect(parseShadowTracker("{oops")).toEqual(emptyShadowTracker());
    expect(parseShadowTracker("null")).toEqual(emptyShadowTracker());
    expect(
      parseShadowTracker(
        '{"xd":{"216":"snagged","x":"snagged","-1":"purified","4":"lost"},"colosseum":7}',
      ),
    ).toEqual({ colosseum: {}, xd: { 216: "snagged" } });
  });
});
