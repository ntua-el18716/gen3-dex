import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import {
  PALACE_NATURES,
  PIKE_HINTS,
  PIKE_STATUS_ODDS,
  PYRAMID_ABILITY_RATES,
  PYRAMID_FLOOR_SLOTS,
  PYRAMID_PICKUP_ITEMS,
  PYRAMID_ROUND_GUIDES,
  palaceDominantGroup,
  pyramidAbilityPickups,
  pyramidFloorPickups,
  pyramidRoundGuide,
} from "./frontier-guides";

describe("Battle Pike guide", () => {
  it("covers all 9 room types across the 5 attendant hints", () => {
    const rooms = PIKE_HINTS.flatMap((h) => h.rooms.map((r) => r.room));
    expect(new Set(rooms).size).toBe(9);
    expect(rooms).toHaveLength(9);
  });

  it("has status odds summing to 100%", () => {
    expect(PIKE_STATUS_ODDS.reduce((s, o) => s + o.rate, 0)).toBe(100);
  });
});

describe("Battle Palace guide", () => {
  it("lists all 25 natures with normal and low-HP odds summing to 100%", () => {
    expect(PALACE_NATURES).toHaveLength(25);
    for (const [index, n] of PALACE_NATURES.entries()) {
      expect(n.id).toBe(index);
      expect(n.normal.attack + n.normal.defense + n.normal.support).toBe(100);
      expect(n.lowHp.attack + n.lowHp.defense + n.lowHp.support).toBe(100);
    }
  });

  it("identifies dominant move group for known natures", () => {
    const sassy = PALACE_NATURES.find((n) => n.name === "Sassy")!;
    expect(palaceDominantGroup(sassy.normal)).toBe("attack");
    expect(palaceDominantGroup(sassy.lowHp)).toBe("support");
    const gentle = PALACE_NATURES.find((n) => n.name === "Gentle")!;
    expect(palaceDominantGroup(gentle.normal)).toBe("defense");
    expect(palaceDominantGroup(gentle.lowHp)).toBe("attack");
  });
});

describe("Battle Pyramid guide", () => {
  it("has 20 round themes cycling every 140 floors", () => {
    expect(PYRAMID_ROUND_GUIDES).toHaveLength(20);
    expect(pyramidRoundGuide(0).title).toBe("Paralysis");
    expect(pyramidRoundGuide(7).title).toBe("Poison");
    expect(pyramidRoundGuide(49).title).toBe("Explosion");
    expect(pyramidRoundGuide(133).title).toBe("Normal");
    expect(pyramidRoundGuide(140).title).toBe("Paralysis");
  });

  it("sums ground pickup rates to 100% on every round and floor", () => {
    for (let round = 0; round < 20; round++) {
      for (let floor = 1; floor <= 7; floor++) {
        const drops = pyramidFloorPickups(round, floor);
        expect(drops.reduce((s, d) => s + d.rate, 0)).toBe(100);
        // No duplicate items after merging (e.g. double Lum Berry rounds).
        expect(new Set(drops.map((d) => d.itemKey)).size).toBe(drops.length);
      }
      const ability = pyramidAbilityPickups(round);
      expect(ability.reduce((s, d) => s + d.rate, 0)).toBe(100);
    }
  });

  it("combines duplicate Lum Berry slots in Round 7 floor 1 (15% + 10% = 25%)", () => {
    const drops = pyramidFloorPickups(6, 1);
    const lum = drops.find((d) => d.itemKey === "ITEM_LUM_BERRY");
    expect(lum?.rate).toBe(25);
  });

  it("rejects out-of-range floors", () => {
    expect(() => pyramidFloorPickups(0, 0)).toThrow(RangeError);
    expect(() => pyramidFloorPickups(0, 8)).toThrow(RangeError);
  });
});

// Direct verification against pret/pokeemerald when checked out locally.
const POKEEMERALD = path.resolve("data-src/pokeemerald");

describe.skipIf(!existsSync(POKEEMERALD))(
  "pret/pokeemerald cross-check",
  () => {
    it("matches gBattlePalaceNatureToMoveGroupLikelihood and flavor shifts", () => {
      const src = readFileSync(
        path.join(POKEEMERALD, "src/battle_script_commands.c"),
        "utf8",
      );
      const table =
        /gBattlePalaceNatureToMoveGroupLikelihood[\s\S]*?\{([\s\S]*?)\};/.exec(
          src,
        )?.[1];
      expect(table).toBeDefined();
      const rows = [
        ...table!.matchAll(
          /\[NATURE_(\w+)\]\s*=\s*PALACE_STYLE\(\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)\s*\)/g,
        ),
      ];
      expect(rows).toHaveLength(25);
      for (const [i, match] of rows.entries()) {
        const [, rawName, atk, def, atkLow, defLow] = match;
        const entry = PALACE_NATURES[i]!;
        expect(entry.name.toUpperCase()).toBe(rawName);
        expect(entry.normal.attack).toBe(Number(atk));
        expect(entry.normal.defense).toBe(Number(def));
        expect(entry.lowHp.attack).toBe(Number(atkLow));
        expect(entry.lowHp.defense).toBe(Number(defLow));
      }

      const flavorTable =
        /sBattlePalaceNatureToFlavorTextId[\s\S]*?\{([\s\S]*?)\};/.exec(
          src,
        )?.[1];
      expect(flavorTable).toBeDefined();
      const flavorMap: Record<string, string> = {
        B_MSG_GLINT_IN_EYE: "attack",
        B_MSG_GETTING_IN_POS: "defense",
        B_MSG_GROWL_DEEPLY: "support",
        B_MSG_EAGER_FOR_MORE: "steady",
      };
      const flavorRows = [
        ...flavorTable!.matchAll(/\[NATURE_(\w+)\]\s*=\s*(B_MSG_\w+)/g),
      ];
      expect(flavorRows).toHaveLength(25);
      for (const [i, match] of flavorRows.entries()) {
        expect(PALACE_NATURES[i]!.lowHpShift).toBe(flavorMap[match[2]!]);
      }
    });

    it("matches battle_pike.c sRoomTypeHints", () => {
      const src = readFileSync(
        path.join(POKEEMERALD, "src/battle_pike.c"),
        "utf8",
      );
      const table = /sRoomTypeHints\[\]\s*=\s*\{([\s\S]*?)\};/.exec(src)?.[1];
      expect(table).toBeDefined();
      const hintMap: Record<string, string> = {
        PIKE_HINT_PEOPLE: "people",
        PIKE_HINT_WHISPERING: "whispering",
        PIKE_HINT_NOSTALGIA: "nostalgia",
        PIKE_HINT_POKEMON: "pokemon",
        PIKE_HINT_BRAIN: "brain",
      };
      const lines = [
        ...table!.matchAll(/(PIKE_HINT_\w+),\s*\/\/\s*(PIKE_ROOM_\w+)/g),
      ];
      expect(lines).toHaveLength(9);
      for (const [, hint, room] of lines) {
        const entry = PIKE_HINTS.find((h) => h.key === hintMap[hint!]);
        expect(entry?.rooms.some((r) => r.room === room)).toBe(true);
      }
    });

    it("matches battle_pyramid.c sPickupItemsLvl50, sPickupItemsLvlOpen, sPickupItemSlots, and sPickupPercentages", () => {
      const src = readFileSync(
        path.join(POKEEMERALD, "src/battle_pyramid.c"),
        "utf8",
      );
      for (const name of ["sPickupItemsLvl50", "sPickupItemsLvlOpen"]) {
        const block = new RegExp(
          `${name}\\[TOTAL_PYRAMID_ROUNDS\\]\\[PICKUP_ITEMS_PER_ROUND\\]\\s*=\\s*\\{([\\s\\S]*?)\\};`,
        ).exec(src)?.[1];
        expect(block).toBeDefined();
        const rounds = [...block!.matchAll(/\{([^}]+)\}/g)].map((m) =>
          m[1]!.split(",").map((s) => s.trim()),
        );
        expect(rounds).toEqual(PYRAMID_PICKUP_ITEMS);
      }

      const slotBlock = /sPickupItemSlots\[\]\[2\]\s*=\s*\{([\s\S]*?)\};/.exec(
        src,
      )?.[1];
      expect(slotBlock).toBeDefined();
      const pairs = [...slotBlock!.matchAll(/\{\s*(\d+),\s*(\d+)\}/g)].map(
        (m) => [Number(m[1]), Number(m[2])] as const,
      );
      expect(pairs).toHaveLength(63);
      for (let floor = 0; floor < 7; floor++) {
        let prev = 0;
        const expected = pairs.slice(floor * 9, floor * 9 + 9).map(([c, s]) => {
          const rate = c - prev;
          prev = c;
          return [rate, s] as const;
        });
        expect(PYRAMID_FLOOR_SLOTS[floor]).toEqual(expected);
      }

      const pctBlock =
        /sPickupPercentages\[PICKUP_ITEMS_PER_ROUND\]\s*=\s*\{([^}]+)\}/.exec(
          src,
        )?.[1];
      expect(pctBlock).toBeDefined();
      let prev = 0;
      const pctRates = pctBlock!.split(",").map((s) => {
        const c = Number(s.trim());
        const rate = c - prev;
        prev = c;
        return rate;
      });
      expect(pctRates).toEqual([...PYRAMID_ABILITY_RATES]);
    });
  },
);
