/**
 * The Shadow Pokémon, bosses and Mt. Battle of Colosseum and XD, from the
 * facts read off the discs (scripts/orre/*.json, made by
 * `npm run shadow-pokemon`, `npm run xd-shadow-pokemon` and
 * `npm run orre-teams`) and the hand-written places and list of bosses. The
 * disc files themselves aren't needed here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import type { OrreGame } from "../../../src/db/schema";
import { pickTeams } from "../../orre/bosses";
import { COLOSSEUM_PLACES, XD_PLACES } from "../../orre/places";
import type { ShadowFile } from "../../orre/shadow-pokemon";
import type { TeamsFile } from "../../orre/teams";
import type { XdShadowEntry, XdShadowFile } from "../../orre/xd-shadow-pokemon";
import type { Lookups } from "../context";

const readFacts = (file: string): unknown =>
  JSON.parse(readFileSync(path.resolve("scripts/orre", file), "utf8"));

/** One Shadow Pokémon of either game, before its keys are looked up. */
type Shadow = {
  game: OrreGame;
  pokemon: string;
  level: number;
  battleLevel: number | null;
  heartGauge: number;
  catchRate: number;
  shadowMoves: string[];
  places: string[] | undefined;
  battles: {
    trainerClass: string;
    trainerName: string;
    item: string | null;
    moves: string[];
  }[];
};

export function colosseumShadows(facts: ShadowFile): Shadow[] {
  return facts.shadows.map((s) => ({
    ...s,
    game: "colosseum",
    battleLevel: s.level,
    shadowMoves: ["Shadow Rush"],
    places: COLOSSEUM_PLACES[s.pokemon],
  }));
}

export function xdShadows(facts: XdShadowFile): Shadow[] {
  // Zangoose has an extra record for a scene elsewhere (see XD_PLACES).
  const battlesOf = (s: XdShadowEntry) =>
    s.battles.filter((b) => !b.battle.endsWith("_event"));
  const firstTrainer = (s: XdShadowEntry) =>
    battlesOf(s)[0]?.trainerId ?? Infinity;

  // Trainers are numbered in roughly the story's order; the Shadow table isn't.
  return [...facts.shadows]
    .sort((a, b) => firstTrainer(a) - firstTrainer(b) || a.index - b.index)
    .map((s) => {
      // "haihu" (handing out) marks a gift: only Hordel's Togepi. The disc
      // has it at Lv 30 in the Shadow table but 25 in the story deck. We show
      // 25, as Bulbapedia does; still to be checked in the game.
      const gift = s.battles.some((b) => b.battle.startsWith("haihu"));
      return {
        ...s,
        game: "xd",
        level: gift ? s.battleLevel : s.level,
        battleLevel: gift ? null : s.battleLevel,
        places: XD_PLACES[s.pokemon],
        battles: battlesOf(s).map((b) => ({
          ...b,
          item: s.item,
          moves: s.moves,
        })),
      };
    });
}

export function importOrre(lookups: Lookups) {
  const colosseum = readFacts("colosseum-us.json") as ShadowFile;
  const xd = readFacts("xd-us.json") as XdShadowFile;
  const all = [...colosseumShadows(colosseum), ...xdShadows(xd)];

  const shadows = all.map((s, i) => {
    if (!s.places) throw new Error(`No place for Shadow ${s.pokemon}`);
    return {
      id: i + 1,
      game: s.game,
      pokemonId: lookups.pokemon(s.pokemon),
      level: s.level,
      battleLevel: s.battleLevel,
      heartGauge: s.heartGauge,
      catchRate: s.catchRate,
      shadowMoves: s.shadowMoves.join("|"),
      places: s.places.join("|"),
    };
  });

  const battles = all.flatMap((s, i) =>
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

  const { trainers, trainerMons } = importTeams(lookups, shadows);

  const xdHashes = [
    `common_rel sha256 ${xd.source.commonRelSha256}`,
    `DeckData_Story sha256 ${xd.source.storyDeckSha256}`,
    `DeckData_DarkPokemon sha256 ${xd.source.shadowDeckSha256}`,
  ];
  return {
    sources: [
      {
        key: "source.colosseum",
        value: `${colosseum.source.version}, common_rel sha256 ${colosseum.source.commonRelSha256}`,
      },
      {
        key: "source.xd",
        value: [xd.source.version, ...xdHashes].join(", "),
      },
    ],
    shadows,
    battles,
    trainers,
    trainerMons,
  };
}

/** The bosses and Mt. Battle trainers picked in scripts/orre/bosses.ts. */
function importTeams(
  lookups: Lookups,
  shadows: readonly { id: number; game: OrreGame; pokemonId: number }[],
) {
  const teams = {
    colosseum: readFacts("colosseum-us-teams.json") as TeamsFile,
    xd: readFacts("xd-us-teams.json") as TeamsFile,
  };
  const picked = [
    ...pickTeams("colosseum", teams.colosseum.trainers),
    ...pickTeams("xd", teams.xd.trainers),
  ];
  const trainers = picked.map(({ team: _, ...t }, i) => ({ id: i + 1, ...t }));
  const trainerMons = picked.flatMap((t, i) =>
    t.team.map((m, slot) => {
      const pokemonId = lookups.pokemon(m.pokemon);
      const [move1Id, move2Id, move3Id, move4Id] = m.moves.map((key) =>
        lookups.move(key),
      );
      // A species is a Shadow Pokémon at most once in each game.
      const shadow = shadows.find(
        (s) => s.game === t.game && s.pokemonId === pokemonId,
      );
      if (m.shadow !== undefined && !shadow)
        throw new Error(`${t.trainerName}: unknown Shadow ${m.pokemon}`);
      return {
        trainerId: i + 1,
        slot: slot + 1,
        pokemonId,
        level: m.level,
        heldItemId: m.item === null ? null : lookups.item(m.item),
        move1Id,
        move2Id,
        move3Id,
        move4Id,
        shadowId: m.shadow === undefined ? null : shadow?.id,
      };
    }),
  );
  return { trainers, trainerMons };
}
