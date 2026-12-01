/**
 * Move Tutor locations per Gen 3 game, read directly from pret's
 * `tutor_learnsets.h`, `data/scripts/move_tutors.inc`, and Emerald's
 * `BattleFrontier_Lounge7/scripts.inc`.
 *
 * - Ruby / Sapphire: no move tutors.
 * - Emerald: 10 once-per-save overworld tutors + 20 repeatable Battle
 *   Frontier BP tutors (16 / 24 / 48 BP) = all 30 moves in `gTutorMoves`.
 * - FireRed / LeafGreen: 15 once-per-save overworld tutors (all 15 in
 *   `sTutorMoves`, including Saffron Copycat's Mimic tutor needing a Poké
 *   Doll) + the Cape Brink starter ultimate move tutor (Frenzy Plant,
 *   Blast Burn, Hydro Cannon).
 */
import path from "node:path";

import type { CostUnit, Game } from "../../../src/db/schema";
import {
  GAME_SOURCES,
  Lookups,
  readForGame,
  type GameSource,
} from "../context";
import { parseDesignatedArray } from "../lib/c-parse";
import { loadScriptGraph, type ScriptGraph } from "../lib/map-scripts";
import { mapName } from "../lib/text";
import { DATA_SRC_DIR } from "../sources";
import type { Location } from "./encounters";

export type MoveTutorRow = {
  game: Game;
  moveId: number;
  locationId: number;
  repeatable: boolean;
  cost: number | null;
  costUnit: CostUnit | null;
  note: string | null;
};

/** Parses `[TUTOR_MOVE_X] = MOVE_X` from tutor_learnsets.h. */
function readTutorMoveTable(game: Game): Map<string, string> {
  const src = readForGame(game, "src/data/pokemon/tutor_learnsets.h");
  const arrayName = /gTutorMoves/.test(src) ? "gTutorMoves" : "sTutorMoves";
  const out = new Map<string, string>();
  for (const e of parseDesignatedArray(src, arrayName)) {
    const moveKey = e.body.trim();
    if (moveKey.startsWith("MOVE_")) {
      out.set(e.key, moveKey);
    }
  }
  return out;
}

/** Normalizes `Softboiled` / `MOVE_SOFT_BOILED` to `softboiled` for matching Lounge7 labels. */
function normMove(s: string): string {
  return s
    .replace(/^MOVE_/, "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toLowerCase();
}

export function importMoveTutors(
  lookups: Lookups,
  locations: Location[],
  graphs?: Map<Game, ScriptGraph>,
): MoveTutorRow[] {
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

  const rows: MoveTutorRow[] = [];

  for (const source of GAME_SOURCES) {
    const { game } = source;
    if (source.repo === "pokeruby") continue; // Ruby/Sapphire have no move tutors.

    const graph =
      graphs?.get(game) ??
      loadScriptGraph(path.resolve(DATA_SRC_DIR, source.repo), source.defines);
    const tutorMoves = readTutorMoveTable(game);
    const moveKeyByNorm = new Map<string, string>();
    for (const moveKey of tutorMoves.values()) {
      moveKeyByNorm.set(normMove(moveKey), moveKey);
    }
    const foundTutorMoves = new Set<string>();

    const add = (
      mapKey: string,
      moveKey: string,
      opts: {
        repeatable: boolean;
        cost?: number | null;
        costUnit?: CostUnit | null;
        note?: string | null;
      },
    ) => {
      rows.push({
        game,
        moveId: lookups.move(moveKey, game),
        locationId: ensureLocationId(source, mapKey),
        repeatable: opts.repeatable,
        cost: opts.cost ?? null,
        costUnit: opts.costUnit ?? null,
        note: opts.note ?? null,
      });
    };

    // 1. Overworld once-per-save tutors (`setvar VAR_0x8005, TUTOR_MOVE_… / MOVETUTOR_…`).
    for (const c of graph.commands("setvar")) {
      if (c.args[0] !== "VAR_0x8005") continue;
      const arg = c.args[1] ?? "";
      const tutorConst = arg.startsWith("MOVETUTOR_")
        ? `TUTOR_MOVE_${arg.slice("MOVETUTOR_".length)}`
        : arg.startsWith("TUTOR_MOVE_")
          ? arg
          : null;
      if (!tutorConst) continue;
      const moveKey = tutorMoves.get(tutorConst);
      if (!moveKey) {
        throw new Error(`${game}: unknown tutor constant ${arg} in ${c.label}`);
      }
      const needsPokeDoll = graph
        .commandsIn(c.label)
        .some((k) => k.name === "removeitem" && k.args[0] === "ITEM_POKE_DOLL");
      const maps = [...graph.maps(c.label).keys()];
      if (maps.length === 0) {
        throw new Error(
          `${game}: no map reaches tutor ${c.label} (${moveKey})`,
        );
      }
      foundTutorMoves.add(moveKey);
      for (const mapKey of maps) {
        add(mapKey, moveKey, {
          repeatable: false,
          cost: needsPokeDoll ? 1 : null,
          costUnit: needsPokeDoll ? "item" : null,
          note: needsPokeDoll
            ? "Once per save · Give a Poké Doll"
            : "Once per save",
        });
      }
    }

    // 2. Emerald Battle Frontier Lounge 7 BP tutors (20 repeatable tutors).
    if (game === "emerald") {
      const bpPrefixes = [
        "BattleFrontier_Lounge7_EventScript_ChooseLeftTutorMove",
        "BattleFrontier_Lounge7_EventScript_ChooseRightTutorMove",
      ];
      for (const chooser of bpPrefixes) {
        for (const cmd of graph.commandsIn(chooser)) {
          if (cmd.name !== "case") continue;
          const targetLabel = cmd.args[1];
          if (!targetLabel || targetLabel.endsWith("ExitTutorMoveSelect")) {
            continue;
          }
          const suffix = targetLabel.replace(
            /^BattleFrontier_Lounge7_EventScript_/,
            "",
          );
          const moveKey = moveKeyByNorm.get(normMove(suffix));
          if (!moveKey) {
            throw new Error(
              `emerald: could not match Frontier tutor label ${targetLabel}`,
            );
          }
          const bpCmd = graph
            .commandsIn(targetLabel)
            .find((k) => k.name === "setvar" && k.args[0] === "VAR_0x8008");
          const bp =
            bpCmd && /^\d+$/.test(bpCmd.args[1] ?? "")
              ? Number(bpCmd.args[1])
              : null;
          if (bp === null) {
            throw new Error(
              `emerald: missing BP cost in Frontier tutor label ${targetLabel}`,
            );
          }
          foundTutorMoves.add(moveKey);
          add("MAP_BATTLE_FRONTIER_LOUNGE7", moveKey, {
            repeatable: true,
            cost: bp,
            costUnit: "bp",
            note: "Battle Frontier Move Tutor",
          });
        }
      }
    }

    // Verify every move in tutor_learnsets.h was located on a map.
    const missing = [...tutorMoves.values()].filter(
      (m) => !foundTutorMoves.has(m),
    );
    if (missing.length > 0) {
      throw new Error(
        `${game}: move tutor location missing for ${missing.join(", ")}`,
      );
    }

    // 3. FireRed / LeafGreen Cape Brink starter ultimate move tutor.
    if (source.repo === "pokefirered") {
      const capeMaps = [
        ...graph
          .maps("TwoIsland_CapeBrink_House_EventScript_StarterTutor")
          .keys(),
      ];
      if (capeMaps.length !== 1) {
        throw new Error(
          `${game}: expected 1 Cape Brink tutor map, got ${capeMaps.join(", ")}`,
        );
      }
      const ultimates: [string, string][] = [
        [
          "MOVE_FRENZY_PLANT",
          "Once per save · Lead Venusaur with max friendship",
        ],
        [
          "MOVE_BLAST_BURN",
          "Once per save · Lead Charizard with max friendship",
        ],
        [
          "MOVE_HYDRO_CANNON",
          "Once per save · Lead Blastoise with max friendship",
        ],
      ];
      for (const [moveKey, note] of ultimates) {
        add(capeMaps[0]!, moveKey, { repeatable: false, note });
      }
    }
  }

  // Deduplicate exact matches (e.g. if a label is reached through two events on the same map).
  const seen = new Set<string>();
  return rows.filter((r) => {
    const key = `${r.game}|${r.moveId}|${r.locationId}|${r.repeatable}|${r.cost ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
