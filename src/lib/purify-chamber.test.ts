import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { getTypeChart } from "@/db/damage-queries";
import * as schema from "@/db/schema";
import type { PokemonType } from "@/db/schema";
import { listSpecies } from "@/db/team-queries";

import { POKE_SPOT_SPECIES } from "./poke-spots";
import {
  bestFacing,
  chamberMatcher,
  describeSet,
  emptyChamber,
  gaugeDrop,
  isPerfectRing,
  parseChamber,
  ringMatchups,
  serializeChamber,
  stepsToPurify,
  suggestRing,
  withRingSlot,
  withSet,
  type Typed,
} from "./purify-chamber";

const sqlite = new Database(path.resolve("assets/db/gen3.db"), {
  readonly: true,
});
const db = drizzle(sqlite, { schema });
afterAll(() => sqlite.close());

const match = chamberMatcher(getTypeChart(db));
const t = (type1: PokemonType, type2: PokemonType | null = null): Typed => ({
  type1,
  type2,
});
// Everyone beats the next one clockwise.
const LOOP = [t("fire"), t("grass"), t("water"), t("ground")];

describe("matchups", () => {
  it("follow the type chart, with the Chamber's own exceptions", () => {
    expect(match(t("water"), t("fire"))).toBe("strong");
    expect(match(t("fire"), t("water"))).toBe("weak");
    expect(match(t("fire"), t("psychic"))).toBe("neutral");
    expect(match(t("normal"), t("normal"))).toBe("strong");
    expect(match(t("ground"), t("flying"))).toBe("weak"); // an immunity
  });

  it("agree with Smogon's perfect ring of two-type Pokémon", () => {
    const ring = [
      t("poison", "flying"),
      t("fighting", "grass"),
      t("steel"),
      t("ice", "water"),
    ];
    expect(ringMatchups(ring, match)).toEqual(Array(4).fill("strong"));
    expect(isPerfectRing(ring, match)).toBe(true);
  });

  it("go clockwise: the same ring backwards is weak", () => {
    expect(isPerfectRing(LOOP, match)).toBe(true);
    expect(ringMatchups([...LOOP].reverse(), match)).not.toContain("strong");
  });
});

describe("gaugeDrop", () => {
  it("starts from the number of Pokémon in the ring", () => {
    const same = t("electric"); // resists itself
    expect(gaugeDrop([], "neutral", match)).toBe(0);
    expect(gaugeDrop([same], "neutral", match)).toBe(10);
    expect(gaugeDrop([same, same], "neutral", match)).toBe(27 - 6);
    expect(gaugeDrop([same, same, same], "neutral", match)).toBe(49 - 9);
    expect(gaugeDrop([same, same, same, same], "neutral", match)).toBe(96 - 24);
  });

  it("is highest for a full loop the Shadow Pokémon is strong against", () => {
    expect(gaugeDrop(LOOP, "neutral", match)).toBe(96 + 48);
    expect(gaugeDrop(LOOP, "strong", match)).toBe(192);
    expect(gaugeDrop(LOOP, "weak", match)).toBe(96);
  });

  it("gives the steps to purify", () => {
    expect(stepsToPurify(12000, 192)).toBe(63 * 161);
    expect(stepsToPurify(3000, 0)).toBeNull();
  });
});

describe("bestFacing", () => {
  it("picks the one the Shadow Pokémon beats", () => {
    expect(bestFacing(t("electric"), LOOP, match)).toEqual({
      index: 2,
      matchup: "strong",
    });
    expect(bestFacing(t("electric"), [], match)).toBeNull();
  });
});

describe("suggestRing", () => {
  const species = listSpecies(db);
  const types = (name: string) => species.find((s) => s.name === name)!;

  it("finds a perfect ring among all Pokémon", () => {
    const lugia = types("Lugia");
    const ring = suggestRing(lugia, species, match)!;
    expect(isPerfectRing(ring, match)).toBe(true);
    expect(bestFacing(lugia, ring, match)?.matchup).toBe("strong");
  });

  it("does the best it can with few Pokémon", () => {
    const pool = species.filter((s) => POKE_SPOT_SPECIES.includes(s.id));
    const ring = suggestRing(types("Teddiursa"), pool, match)!;
    expect(new Set(ring.map((p) => p.id)).size).toBe(4);
    expect(suggestRing(types("Lugia"), pool.slice(0, 2), match)).toBeNull();
  });

  it("beats every other order of the same four", () => {
    const four = ["Vulpix", "Oddish", "Seel", "Numel"].map(types);
    const shadow = types("Teddiursa");
    const drop = (ring: Typed[]) =>
      gaugeDrop(ring, bestFacing(shadow, ring, match)!.matchup, match);
    const best = drop(suggestRing(shadow, four, match)!);
    const [a, b, c, d] = four.map((p): Typed => p) as [
      Typed,
      Typed,
      Typed,
      Typed,
    ];
    for (const ring of [
      [a, b, c, d],
      [a, b, d, c],
      [a, c, b, d],
      [a, c, d, b],
      [a, d, b, c],
      [a, d, c, b],
    ])
      expect(best).toBeGreaterThanOrEqual(drop(ring));
  });
});

describe("saved Sets", () => {
  it("survive saving, and malformed data becomes empty places", () => {
    const state = withRingSlot(
      withSet(emptyChamber(), 8, { shadowId: 249 }),
      8,
      2,
      7,
    );
    expect(state).toHaveLength(9);
    expect(parseChamber(serializeChamber(state))).toEqual(state);
    expect(parseChamber("nope")).toEqual(emptyChamber());
    expect(parseChamber('{"a":1}')).toEqual(emptyChamber());
    expect(
      parseChamber('[{"shadowId":999,"ring":[1,"x",2.5]},null]')[0],
    ).toEqual({ shadowId: null, ring: [1, null, null, null] });
  });
});

describe("describeSet", () => {
  const byId = new Map(listSpecies(db).map((p) => [p.id, p]));
  const gauges = new Map([[216, { heartGauge: 3000 }]]);
  // Growlithe, Tangela, Squirtle, Sandshrew: a full loop. Teddiursa inside.
  const loop = { shadowId: 216, ring: [58, 114, 7, 27] };

  it("sums up a full Set", () => {
    const d = describeSet(loop, byId, gauges, match);
    expect(d.perfect).toBe(true);
    expect(d.drop).toBe(144);
    expect(d.steps).toBe(21 * 161);
    expect(d.matchups).toEqual(Array(4).fill("strong"));
    expect(d.facingSlot).toBe(0);
  });

  it("closes the ring over empty places", () => {
    const d = describeSet(
      { shadowId: null, ring: [58, null, 114, null] },
      byId,
      gauges,
      match,
    );
    expect(d.matchups).toEqual(["strong", null, "weak", null]);
    expect(d.drop).toBe(27 + 6 - 3);
    expect(d.steps).toBeNull();
  });

  it("handles an empty Set", () => {
    const d = describeSet(emptyChamber()[0]!, byId, gauges, match);
    expect(d).toMatchObject({ drop: 0, steps: null, facing: null });
  });
});
