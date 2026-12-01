/**
 * Where items (including TMs and HMs) are obtained in every Gen 3 game, read
 * directly from pret's map scripts and map.json hidden items:
 *
 * - Overworld item balls (`finditem`)
 * - Hidden ground items (`map.json` bg_events of type `hidden_item`)
 * - Poké Marts and specialty shops (`pokemart` + `.2byte ITEM_…` lists)
 * - Game Corner coin prizes (Mauville City & Celadon City)
 * - Battle Frontier Exchange Service Corner BP items (Emerald)
 * - NPC gifts, Gym Leader TM rewards, and story items (`giveitem`,
 *   `giveitem_msg`, `additem`)
 */
import path from "node:path";

import type { CostUnit, Game, ItemLocationKind } from "../../../src/db/schema";
import { GAME_SOURCES, Lookups, type GameSource } from "../context";
import { preprocess } from "../lib/c-parse";
import { loadScriptGraph, type ScriptGraph } from "../lib/map-scripts";
import { readSource, sourceExists } from "../lib/source";
import { mapName } from "../lib/text";
import { DATA_SRC_DIR } from "../sources";
import type { Location } from "./encounters";

export type ItemLocationRow = {
  game: Game;
  itemId: number;
  locationId: number;
  kind: ItemLocationKind;
  count: number;
  cost: number | null;
  costUnit: CostUnit | null;
  note: string | null;
};

/** Maps a game never lets the player reach (or unused/test maps). */
const UNREACHABLE_MAPS: Partial<Record<Game, RegExp>> = {
  ruby: /^MAP_AQUA_HIDEOUT_/,
  sapphire: /^MAP_MAGMA_HIDEOUT_/,
};

const SKIP_MAP_RE =
  /UNUSED|UNDEFINED|DYNAMIC|INSIDE_OF_TRUCK|SECRET_BASE|LINK_CONTEST_ROOM/i;

/** Internal obtain_item.inc helper labels whose `additem` is called by `giveitem`/`finditem`. */
const OBTAIN_HELPER_VARS = new Set(["VAR_0x8000", "ITEMID", "VAR_0x8005"]);

function isReachableMap(game: Game, mapKey: string): boolean {
  if (SKIP_MAP_RE.test(mapKey)) return false;
  if (UNREACHABLE_MAPS[game]?.test(mapKey)) return false;
  return true;
}

/** Reads `.set NAME, VALUE` constants from a repo file (e.g. pokeruby version.inc or Game Corner prices). */
function readAsmConstants(
  source: GameSource,
  relPath: string,
): Map<string, string> {
  const out = new Map<string, string>();
  if (!sourceExists(source.repo, relPath)) return out;
  const src = preprocess(
    readSource(source.repo, relPath)
      .replace(/^\s*\.(ifdef|ifndef|else)\b/gm, "#$1")
      .replace(/^\s*\.(endif|endc)\b/gm, "#endif"),
    source.defines,
  );
  for (const m of src.matchAll(/^\s*\.set\s+(\w+)\s*,\s*(\w+)/gm)) {
    out.set(m[1]!, m[2]!);
  }
  return out;
}

/** Reads `FOREACH_TM` / `FOREACH_HM` from Emerald's `tms_hms.h` → `ITEM_TM_EARTHQUAKE: ITEM_TM26`. */
function readTmHmAliases(source: GameSource): Map<string, string> {
  const out = new Map<string, string>();
  const file = "include/constants/tms_hms.h";
  if (!sourceExists(source.repo, file)) return out;
  const src = readSource(source.repo, file);
  const tmBlock =
    /#define\s+FOREACH_TM\(F\)([\s\S]*?)\n\s*\n/.exec(src)?.[1] ?? "";
  let idx = 1;
  for (const m of tmBlock.matchAll(/F\((\w+)\)/g)) {
    out.set(`ITEM_TM_${m[1]}`, `ITEM_TM${String(idx).padStart(2, "0")}`);
    idx++;
  }
  const hmBlock =
    /#define\s+FOREACH_HM\(F\)([\s\S]*?)\n\s*\n/.exec(src)?.[1] ?? "";
  idx = 1;
  for (const m of hmBlock.matchAll(/F\((\w+)\)/g)) {
    out.set(`ITEM_HM_${m[1]}`, `ITEM_HM${String(idx).padStart(2, "0")}`);
    idx++;
  }
  return out;
}

/** Resolves a script numeric token (literal integer or `.set` constant). */
function resolveNumber(
  token: string | undefined,
  constants: Map<string, string>,
): number | null {
  if (!token) return null;
  const resolved = constants.get(token) ?? token;
  return /^\d+$/.test(resolved) ? Number(resolved) : null;
}

export function importItemLocations(
  lookups: Lookups,
  locations: Location[],
  graphs?: Map<Game, ScriptGraph>,
): ItemLocationRow[] {
  const locationIds = new Map(
    locations.map((l) => [`${l.region}:${l.key}`, l.id]),
  );
  const ensureLocationId = (source: GameSource, mapKey: string): number => {
    const key = `${source.region}:${mapKey}`;
    let id = locationIds.get(key);
    if (id === undefined) {
      id = locations.length + 1;
      locations.push({
        id,
        key: mapKey,
        name: mapName(mapKey),
        region: source.region,
      });
      locationIds.set(key, id);
    }
    return id;
  };

  const rows: ItemLocationRow[] = [];

  for (const source of GAME_SOURCES) {
    const { game } = source;
    const graph =
      graphs?.get(game) ??
      loadScriptGraph(path.resolve(DATA_SRC_DIR, source.repo), source.defines);
    const aliases = new Map([
      ...readAsmConstants(source, "constants/version.inc"),
      ...readTmHmAliases(source),
    ]);
    const mauvilleConsts = readAsmConstants(
      source,
      "data/maps/MauvilleCity_GameCorner/scripts.inc",
    );

    const resolveItemId = (rawKey: string | undefined): number | null => {
      if (!rawKey) return null;
      const key = aliases.get(rawKey) ?? rawKey;
      if (!key.startsWith("ITEM_") || key === "ITEM_NONE") return null;
      return lookups.optionalItem(key, game);
    };

    const add = (
      mapKey: string,
      itemKey: string,
      kind: ItemLocationKind,
      opts: {
        count?: number;
        cost?: number | null;
        costUnit?: CostUnit | null;
        note?: string | null;
      } = {},
    ) => {
      if (!isReachableMap(game, mapKey)) return;
      const itemId = resolveItemId(itemKey);
      if (itemId === null) return;
      rows.push({
        game,
        itemId,
        locationId: ensureLocationId(source, mapKey),
        kind,
        count: opts.count ?? 1,
        cost: opts.cost ?? null,
        costUnit: opts.costUnit ?? null,
        note: opts.note ?? null,
      });
    };

    // 1. Overworld item balls (`finditem ITEM_…[, qty]`).
    for (const c of graph.commands("finditem")) {
      const itemArg = c.args[0];
      if (!itemArg) continue;
      const qty = /^\d+$/.test(c.args[1] ?? "") ? Number(c.args[1]) : 1;
      const items = itemArg.startsWith("ITEM_")
        ? [itemArg]
        : graph.values(itemArg, c.label).filter((v) => v.startsWith("ITEM_"));
      for (const [map, events] of graph.maps(c.label)) {
        for (const it of items) {
          add(map, it, "find", { count: events * qty });
        }
      }
    }

    // 2. Hidden items (`map.json` bg_events with type === "hidden_item").
    for (const h of graph.hiddenItems()) {
      add(h.map, h.item, "hidden", { count: h.quantity });
    }

    // 3. Poké Marts (`pokemart <ListLabel>` → `.2byte ITEM_…`).
    for (const c of graph.commands("pokemart")) {
      const listLabel = c.args[0];
      if (!listLabel) continue;
      const martItems = graph
        .commandsIn(listLabel)
        .filter((k) => k.name === ".2byte" && k.args[0]?.startsWith("ITEM_"))
        .map((k) => k.args[0]!);
      for (const [map] of graph.maps(c.label)) {
        for (const it of martItems) {
          add(map, it, "shop");
        }
      }
    }

    // 4. Emerald Battle Frontier Exchange Service Corner (BP items).
    if (game === "emerald") {
      for (const c of graph.commands("setvar")) {
        if (
          c.args[0] !== "VAR_0x8009" ||
          !c.args[1]?.startsWith("ITEM_") ||
          !c.label.startsWith("BattleFrontier_ExchangeServiceCorner_")
        ) {
          continue;
        }
        const costCmd = graph
          .commandsIn(c.label)
          .find((k) => k.name === "setvar" && k.args[0] === "VAR_0x8008");
        const bp = resolveNumber(costCmd?.args[1], mauvilleConsts);
        for (const [map] of graph.maps(c.label)) {
          add(map, c.args[1]!, "bp", { cost: bp, costUnit: bp ? "bp" : null });
        }
      }
    }

    // 5. FRLG Celadon City Game Corner Prize Room (TM & Hold Item coin prizes).
    if (source.repo === "pokefirered") {
      for (const c of graph.commands("setvar")) {
        if (
          c.args[0] !== "VAR_TEMP_1" ||
          !c.args[1]?.startsWith("ITEM_") ||
          !c.label.startsWith("CeladonCity_GameCorner_PrizeRoom_")
        ) {
          continue;
        }
        const costCmd = graph
          .commandsIn(c.label)
          .find((k) => k.name === "setvar" && k.args[0] === "VAR_TEMP_2");
        const coins = resolveNumber(costCmd?.args[1], mauvilleConsts);
        for (const [map] of graph.maps(c.label)) {
          add(map, c.args[1]!, "prize", {
            cost: coins,
            costUnit: coins ? "coins" : null,
          });
        }
      }
    }

    // 6. Gifts, story items, Gym TM rewards, Mauville Game Corner TMs, and
    //    vending-machine / special shops (`giveitem`, `giveitem_msg`, `additem`).
    const handledSpecialLabels = new Set([
      "BattleFrontier_ExchangeServiceCorner_EventScript_TryGiveItem",
      "CeladonCity_GameCorner_PrizeRoom_EventScript_TryGivePrize",
    ]);

    const itemGiveCommands = [
      ...graph.commands("giveitem").map((c) => ({ c, itemArg: c.args[0] })),
      ...graph.commands("giveitem_msg").map((c) => ({ c, itemArg: c.args[1] })),
      ...graph.commands("additem").map((c) => ({ c, itemArg: c.args[0] })),
    ];

    for (const { c, itemArg } of itemGiveCommands) {
      if (!itemArg || OBTAIN_HELPER_VARS.has(itemArg)) continue;
      if (handledSpecialLabels.has(c.label)) continue;

      const labelCmds = graph.commandsIn(c.label);
      const removeCoinsCmd = labelCmds.find((k) => k.name === "removecoins");
      const removeMoneyCmd = labelCmds.find((k) => k.name === "removemoney");

      const items = itemArg.startsWith("ITEM_")
        ? [itemArg]
        : graph.values(itemArg, c.label).filter((v) => v.startsWith("ITEM_"));
      if (items.length === 0) continue;

      let kind: ItemLocationKind = "gift";
      let cost: number | null = null;
      let costUnit: CostUnit | null = null;

      if (removeCoinsCmd) {
        kind = "prize";
        cost = resolveNumber(removeCoinsCmd.args[0], mauvilleConsts);
        costUnit = cost !== null ? "coins" : null;
      } else if (removeMoneyCmd) {
        kind = "shop";
        cost = resolveNumber(removeMoneyCmd.args[0], mauvilleConsts);
        costUnit = cost !== null ? "money" : null;
      } else {
        // Check direct ancestors for vending machine / shop payment (e.g. Lilycove Rooftop).
        const ancestors = graph.ancestors(c.label);
        const hasTakeBp = [...ancestors].some((l) =>
          graph
            .commandsIn(l)
            .some(
              (k) =>
                k.name === "special" &&
                k.args[0] === "TakeFrontierBattlePoints",
            ),
        );
        if (hasTakeBp) continue; // Already handled by BP pass above.
      }

      for (const [map] of graph.maps(c.label)) {
        for (const it of items) {
          add(map, it, kind, { cost, costUnit });
        }
      }
    }
  }

  return mergeDuplicates(rows);
}

/**
 * Combines duplicate rows for the same game, item, place, method, and price.
 * Ground/hidden items sum their counts; shops, gifts, prizes, and BP rewards stay 1.
 */
function mergeDuplicates(rows: ItemLocationRow[]): ItemLocationRow[] {
  const merged = new Map<string, ItemLocationRow>();
  for (const row of rows) {
    const key = [
      row.game,
      row.itemId,
      row.locationId,
      row.kind,
      row.cost ?? "",
      row.costUnit ?? "",
    ].join("|");
    const existing = merged.get(key);
    if (existing) {
      if (row.kind === "find" || row.kind === "hidden") {
        existing.count += row.count;
      }
    } else {
      merged.set(key, { ...row });
    }
  }
  return [...merged.values()];
}
