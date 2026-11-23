import { and, eq } from "drizzle-orm";

import {
  planEggMoveBreeding,
  type BreedingSpecies,
  type DirectLearn,
  type EggMoveBreedingPlan,
  type EvolutionEdge,
} from "@/lib/breeding";

import type { Db } from "./queries";
import {
  encounter,
  evolution,
  GAMES,
  learnset,
  machine,
  move,
  pokemon,
  staticEncounter,
  type Game,
} from "./schema";

type StaticBreedingCache = {
  speciesList: BreedingSpecies[];
  evolutions: EvolutionEdge[];
  machineByMove: Map<number, string>;
  inGameByGame: Map<Game, Set<number>>;
};

const cache = new WeakMap<Db, StaticBreedingCache>();

function getStaticData(db: Db): StaticBreedingCache {
  let entry = cache.get(db);
  if (entry) return entry;

  const speciesList = db
    .select({
      id: pokemon.id,
      name: pokemon.name,
      type1: pokemon.type1,
      type2: pokemon.type2,
      genderRatio: pokemon.genderRatio,
      eggGroup1: pokemon.eggGroup1,
      eggGroup2: pokemon.eggGroup2,
    })
    .from(pokemon)
    .all();

  const evolutions = db
    .select({ from: evolution.fromPokemonId, to: evolution.toPokemonId })
    .from(evolution)
    .all();

  const machineByMove = new Map(
    db
      .select({ moveId: machine.moveId, label: machine.label })
      .from(machine)
      .all()
      .map((m) => [m.moveId, m.label]),
  );

  entry = {
    speciesList,
    evolutions,
    machineByMove,
    inGameByGame: new Map(),
  };
  cache.set(db, entry);
  return entry;
}

function getInGameIds(db: Db, game: Game): Set<number> {
  const data = getStaticData(db);
  let ids = data.inGameByGame.get(game);
  if (ids) return ids;

  ids = new Set<number>([
    ...db
      .selectDistinct({ id: encounter.pokemonId })
      .from(encounter)
      .where(eq(encounter.game, game))
      .all()
      .map((r) => r.id),
    ...db
      .selectDistinct({ id: staticEncounter.pokemonId })
      .from(staticEncounter)
      .where(eq(staticEncounter.game, game))
      .all()
      .map((r) => r.id),
  ]);
  data.inGameByGame.set(game, ids);
  return ids;
}

function planForGame(
  db: Db,
  pokemonId: number,
  moveId: number,
  game: Game,
): EggMoveBreedingPlan | null {
  const { speciesList, evolutions, machineByMove } = getStaticData(db);
  const rows = db
    .select({
      pokemonId: learnset.pokemonId,
      method: learnset.method,
      level: learnset.level,
    })
    .from(learnset)
    .where(and(eq(learnset.moveId, moveId), eq(learnset.game, game)))
    .all();

  const machineLabel = machineByMove.get(moveId) ?? null;
  const directLearns: DirectLearn[] = [];
  const eggMoveOwners = new Set<number>();

  for (const r of rows) {
    if (r.method === "egg") {
      eggMoveOwners.add(r.pokemonId);
    } else {
      directLearns.push({
        pokemonId: r.pokemonId,
        method: r.method,
        level: r.level,
        machine: r.method === "machine" ? machineLabel : null,
      });
    }
  }

  return planEggMoveBreeding({
    targetId: pokemonId,
    moveId,
    speciesList,
    evolutions,
    directLearns,
    eggMoveOwners,
    inGameIds: getInGameIds(db, game),
  });
}

export type EggMoveBreedingDetail = EggMoveBreedingPlan & {
  move: {
    id: number;
    name: string;
    type: typeof move.$inferSelect.type;
    power: number;
    accuracy: number;
    pp: number;
    description: string;
    machine: string | null;
  };
  /**
   * When impossible in `game` (e.g. a Ruby/Sapphire egg move requiring an
   * Emerald or FRLG Move Tutor), the other Gen 3 games where it can be bred.
   */
  otherGames: Game[];
};

/**
 * Full breeding guide for an egg move on a Pokémon (or any of its evolutions)
 * in one Gen 3 game. Returns null if the move is not an egg move of that line.
 */
export function getEggMoveBreeding(
  db: Db,
  pokemonId: number,
  moveId: number,
  game: Game,
): EggMoveBreedingDetail | null {
  const moveRow = db.select().from(move).where(eq(move.id, moveId)).get();
  if (!moveRow) return null;

  const plan = planForGame(db, pokemonId, moveId, game);
  if (!plan) return null;

  const otherGames = plan.impossible
    ? GAMES.filter(
        (g) =>
          g !== game &&
          !(planForGame(db, pokemonId, moveId, g)?.impossible ?? true),
      )
    : [];

  const { machineByMove } = getStaticData(db);
  return {
    ...plan,
    move: {
      id: moveRow.id,
      name: moveRow.name,
      type: moveRow.type,
      power: moveRow.power,
      accuracy: moveRow.accuracy,
      pp: moveRow.pp,
      description: moveRow.description,
      machine: machineByMove.get(moveId) ?? null,
    },
    otherGames,
  };
}
