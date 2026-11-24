import { describe, expect, it } from "vitest";

import {
  EMPTY_FRONTIER_SYMBOLS,
  frontierSymbolSummary,
  nextSymbolTier,
  parseFrontierSymbols,
  serializeFrontierSymbols,
} from "./frontier-symbols";

describe("frontier-symbols", () => {
  it("cycles none -> silver -> gold -> none", () => {
    expect(nextSymbolTier("none")).toBe("silver");
    expect(nextSymbolTier("silver")).toBe("gold");
    expect(nextSymbolTier("gold")).toBe("none");
  });

  it("summarizes earned (silver + gold) and gold counts", () => {
    const state = {
      ...EMPTY_FRONTIER_SYMBOLS,
      tower: "gold" as const,
      dome: "silver" as const,
      pyramid: "gold" as const,
    };
    expect(frontierSymbolSummary(state)).toEqual({
      earned: 3,
      gold: 2,
      total: 7,
    });
  });

  it("round-trips JSON and ignores invalid entries", () => {
    const state = {
      ...EMPTY_FRONTIER_SYMBOLS,
      pike: "silver" as const,
      factory: "gold" as const,
    };
    expect(parseFrontierSymbols(serializeFrontierSymbols(state))).toEqual(
      state,
    );
    expect(parseFrontierSymbols('{"tower":"platinum","dome":"gold"}')).toEqual({
      ...EMPTY_FRONTIER_SYMBOLS,
      dome: "gold",
    });
    expect(parseFrontierSymbols("not json")).toEqual(EMPTY_FRONTIER_SYMBOLS);
  });
});
