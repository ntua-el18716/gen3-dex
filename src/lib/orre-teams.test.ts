import { describe, expect, it } from "vitest";

import { bossSections, MT_BATTLE_AREAS, mtBattleArea } from "./orre-teams";

const mt = Array.from({ length: 100 }, (_, i) => ({
  section: "mt-battle" as const,
  battle: i + 1,
}));

describe("GameCube teams", () => {
  it("groups a battle's teams, and leaves Mt. Battle out of the bosses", () => {
    const teams = [
      { section: "after" as const, battle: 1, id: 4 },
      { section: "story" as const, battle: 1, id: 1 },
      { section: "story" as const, battle: 2, id: 2 },
      { section: "story" as const, battle: 2, id: 3 },
      { ...mt[0]!, id: 5 },
    ];
    expect(
      bossSections(teams).map((s) => [
        s.section,
        s.battles.map((b) => b.map((t) => t.id)),
      ]),
    ).toEqual([
      ["story", [[1], [2, 3]]],
      ["after", [[4]]],
    ]);
  });

  it("splits Mt. Battle into areas of ten", () => {
    expect(mtBattleArea(mt, 1).map((t) => t.battle)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(MT_BATTLE_AREAS.flatMap((a) => mtBattleArea(mt, a))).toEqual(mt);
  });
});
