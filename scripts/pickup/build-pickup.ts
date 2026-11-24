/**
 * Builds the Gen 3 Pickup tables directly from pret's battle_script_commands.c:
 *
 *   npm run pickup   (after npm run fetch-sources and npm run import)
 *
 * - Ruby / Sapphire: flat 10-item table across all levels.
 * - FireRed / LeafGreen: flat 16-item table across all levels.
 * - Emerald: 10 level brackets (1–10, 11–20, …, 91–100), each drawing 9 common
 *   slots from sPickupItems[bracket + 0..8] + 2 rare 1% slots from
 *   sRarePickupItems[bracket + 0..1].
 *
 * Writes src/generated/pickup.ts with exact item IDs matching assets/db/gen3.db.
 */
import Database from "better-sqlite3";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { parseConstants, stripComments } from "../import/lib/c-parse";
import { DATA_SRC_DIR } from "../import/sources";

const GENERATED = path.resolve("src/generated/pickup.ts");

export type PickupSlot = {
  itemId: number;
  name: string;
  /** Percentage chance (1–100) when Pickup triggers (10% after winning a battle). */
  rate: number;
  /** True for Emerald's two 1% rare slots. */
  rare: boolean;
};

function extractArrayBody(src: string, name: string): string {
  const clean = stripComments(src);
  const re = new RegExp(`${name}\\s*\\[\\s*\\]\\s*=\\s*\\{([\\s\\S]*?)\\};`);
  const m = clean.match(re);
  if (!m) throw new Error(`Couldn't find ${name}[]`);
  return m[1]!;
}

/** Parses Ruby/Sapphire's alternating `ITEM_X, cumulativeChance` table. */
export function parseRubyPickup(src: string): { key: string; rate: number }[] {
  const body = extractArrayBody(src, "sPickupItems");
  const entries = [...body.matchAll(/(ITEM_\w+)\s*,\s*(\d+)/g)];
  if (entries.length === 0) throw new Error("Empty pokeruby sPickupItems");
  const out: { key: string; rate: number }[] = [];
  let prev = 0;
  entries.forEach((m, i) => {
    const key = m[1]!;
    const val = Number(m[2]);
    // Last entry is stored as its direct chance (1) because the loop breaks before it.
    const rate = i === entries.length - 1 ? 100 - prev : val - prev;
    if (i === entries.length - 1 && val !== rate) {
      throw new Error(
        `Unexpected pokeruby final Pickup chance: ${val} vs ${rate}`,
      );
    }
    prev += rate;
    out.push({ key, rate });
  });
  if (prev !== 100) throw new Error(`pokeruby Pickup sum ${prev} !== 100`);
  return out;
}

/** Parses FireRed/LeafGreen's `{ ITEM_X, cumulativeChance }` struct table. */
export function parseFrlgPickup(src: string): { key: string; rate: number }[] {
  const body = extractArrayBody(src, "sPickupItems");
  const entries = [...body.matchAll(/\{\s*(ITEM_\w+)\s*,\s*(\d+)\s*\}/g)];
  if (entries.length === 0) throw new Error("Empty pokefirered sPickupItems");
  const out: { key: string; rate: number }[] = [];
  let prev = 0;
  entries.forEach((m, i) => {
    const key = m[1]!;
    const val = Number(m[2]);
    const rate = i === entries.length - 1 ? 100 - prev : val - prev;
    if (i === entries.length - 1 && val !== rate) {
      throw new Error(
        `Unexpected pokefirered final Pickup chance: ${val} vs ${rate}`,
      );
    }
    prev += rate;
    out.push({ key, rate });
  });
  if (prev !== 100) throw new Error(`pokefirered Pickup sum ${prev} !== 100`);
  return out;
}

/** Parses Emerald's sPickupItems, sRarePickupItems, and sPickupProbabilities. */
export function parseEmeraldPickup(src: string): {
  common: string[];
  rare: string[];
  probs: number[];
} {
  const common = [
    ...extractArrayBody(src, "sPickupItems").matchAll(/\bITEM_\w+\b/g),
  ].map((m) => m[0]);
  const rare = [
    ...extractArrayBody(src, "sRarePickupItems").matchAll(/\bITEM_\w+\b/g),
  ].map((m) => m[0]);
  const cumulative = [
    ...extractArrayBody(src, "sPickupProbabilities").matchAll(/\b\d+\b/g),
  ].map((m) => Number(m[0]));

  if (common.length !== 18 || rare.length !== 11 || cumulative.length !== 9) {
    throw new Error(
      `Unexpected Emerald Pickup table lengths: common=${common.length}, rare=${rare.length}, probs=${cumulative.length}`,
    );
  }
  const probs: number[] = [];
  let prev = 0;
  for (const c of cumulative) {
    probs.push(c - prev);
    prev = c;
  }
  if (prev !== 98) throw new Error(`Emerald common probs sum ${prev} !== 98`);
  return { common, rare, probs };
}

function main() {
  const db = new Database(path.resolve("assets/db/gen3.db"), {
    readonly: true,
  });
  const itemRows = db.prepare("SELECT id, key, name FROM item").all() as {
    id: number;
    key: string;
    name: string;
  }[];
  db.close();
  const itemsById = new Map(itemRows.map((r) => [r.id, r.name]));
  const itemsByKey = new Map(
    itemRows.map((r) => [r.key, { itemId: r.id, name: r.name }]),
  );

  // Cache per-repo constant maps
  const repoConstants = new Map<string, Map<string, number>>();
  const resolveFast = (repo: string, key: string) => {
    const byKey = itemsByKey.get(key);
    if (byKey) return byKey;
    let map = repoConstants.get(repo);
    if (!map) {
      map = parseConstants([
        readFileSync(
          path.resolve(DATA_SRC_DIR, repo, "include/constants/items.h"),
          "utf8",
        ),
      ]);
      repoConstants.set(repo, map);
    }
    const id = map.get(key);
    if (id === undefined) throw new Error(`Unknown ${repo} constant ${key}`);
    const name = itemsById.get(id);
    if (!name) throw new Error(`Item #${id} (${key}) missing from gen3.db`);
    return { itemId: id, name };
  };

  const rsRaw = parseRubyPickup(
    readFileSync(
      path.resolve(DATA_SRC_DIR, "pokeruby/src/battle_script_commands.c"),
      "utf8",
    ),
  );
  const frlgRaw = parseFrlgPickup(
    readFileSync(
      path.resolve(DATA_SRC_DIR, "pokefirered/src/battle_script_commands.c"),
      "utf8",
    ),
  );
  const emeraldRaw = parseEmeraldPickup(
    readFileSync(
      path.resolve(DATA_SRC_DIR, "pokeemerald/src/battle_script_commands.c"),
      "utf8",
    ),
  );

  const rs: PickupSlot[] = rsRaw.map(({ key, rate }) => ({
    ...resolveFast("pokeruby", key),
    rate,
    rare: false,
  }));

  const frlg: PickupSlot[] = frlgRaw.map(({ key, rate }) => ({
    ...resolveFast("pokefirered", key),
    rate,
    rare: false,
  }));

  // Emerald: 10 level brackets (bracket 0 = Lv 1–10, …, bracket 9 = Lv 91–100).
  const emerald: { minLevel: number; maxLevel: number; slots: PickupSlot[] }[] =
    Array.from({ length: 10 }, (_, bracket) => {
      const slots: PickupSlot[] = [
        ...emeraldRaw.probs.map((rate, j) => ({
          ...resolveFast("pokeemerald", emeraldRaw.common[bracket + j]!),
          rate,
          rare: false,
        })),
        {
          ...resolveFast("pokeemerald", emeraldRaw.rare[bracket]!),
          rate: 1,
          rare: true,
        },
        {
          ...resolveFast("pokeemerald", emeraldRaw.rare[bracket + 1]!),
          rate: 1,
          rare: true,
        },
      ];
      return {
        minLevel: bracket * 10 + 1,
        maxLevel: (bracket + 1) * 10,
        slots,
      };
    });

  const source = `// Generated by scripts/pickup/build-pickup.ts from pret's battle_script_commands.c. Do not edit.

export type PickupSlot = {
  itemId: number;
  name: string;
  rate: number;
  rare: boolean;
};

export type EmeraldPickupBracket = {
  minLevel: number;
  maxLevel: number;
  slots: PickupSlot[];
};

/** Ruby & Sapphire: flat table across all levels. */
export const RUBY_SAPPHIRE_PICKUP: readonly PickupSlot[] = ${JSON.stringify(rs, null, 2)};

/** FireRed & LeafGreen: flat table across all levels. */
export const FRLG_PICKUP: readonly PickupSlot[] = ${JSON.stringify(frlg, null, 2)};

/** Emerald: 10 level brackets (Lv 1–10 through Lv 91–100), 9 common + 2 rare 1% slots. */
export const EMERALD_PICKUP: readonly EmeraldPickupBracket[] = ${JSON.stringify(emerald, null, 2)};
`;

  mkdirSync(path.dirname(GENERATED), { recursive: true });
  writeFileSync(GENERATED, source);
  console.log(
    `✓ Wrote Pickup tables (R/S: ${rs.length}, FR/LG: ${frlg.length}, Emerald: ${emerald.length} brackets) to ${path.relative(process.cwd(), GENERATED)}`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename)
) {
  main();
}
