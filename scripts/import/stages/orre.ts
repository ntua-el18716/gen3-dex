/**
 * Colosseum's Shadow Pokémon, from the facts read off the disc
 * (scripts/orre/colosseum-us.json, made by `npm run shadow-pokemon`) and the
 * hand-written places. The disc file itself isn't needed here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { COLOSSEUM_PLACES } from "../../orre/places";
import type { ShadowFile } from "../../orre/shadow-pokemon";
import type { Lookups } from "../context";

const FACTS = path.resolve("scripts/orre/colosseum-us.json");

export function importOrre(lookups: Lookups) {
  const facts = JSON.parse(readFileSync(FACTS, "utf8")) as ShadowFile;

  const shadows = facts.shadows.map((s, i) => {
    const places = COLOSSEUM_PLACES[s.pokemon];
    if (!places) throw new Error(`No place for Shadow ${s.pokemon}`);
    return {
      id: i + 1,
      game: "colosseum" as const,
      pokemonId: lookups.pokemon(s.pokemon),
      level: s.level,
      heartGauge: s.heartGauge,
      catchRate: s.catchRate,
      places: places.join("|"),
    };
  });

  const battles = facts.shadows.flatMap((s, i) =>
    s.battles.map((b, j) => {
      const [move1Id, move2Id, move3Id, move4Id] = b.moves.map((m) =>
        lookups.move(m),
      );
      return {
        shadowId: i + 1,
        battle: j + 1,
        trainerClass: b.trainerClass,
        trainerName: b.trainerName,
        heldItemId: b.item === null ? null : lookups.item(b.item),
        move1Id,
        move2Id,
        move3Id,
        move4Id,
      };
    }),
  );

  const { version, commonRelSha256 } = facts.source;
  return {
    source: `${version}, common_rel sha256 ${commonRelSha256}`,
    shadows,
    battles,
  };
}
