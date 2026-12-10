import { eq } from "drizzle-orm";

import {
  rankEvSpots,
  type EvMethodFilter,
  type EvSpot,
  type RawEncounterSlot,
} from "@/lib/ev-spots";

import type { Db } from "./queries";
import { encounter, location, pokemon, type Game, type Stat } from "./schema";

const slotCache = new WeakMap<Db, Map<Game, RawEncounterSlot[]>>();
const rankedCache = new WeakMap<Db, Map<string, EvSpot[]>>();

/** Whether `game`'s encounter slots are already cached in memory for `db`. */
export function hasCachedEvSlots(db: Db, game: Game): boolean {
  return slotCache.get(db)?.has(game) ?? false;
}

function getGameEncounterSlots(db: Db, game: Game): RawEncounterSlot[] {
  let byGame = slotCache.get(db);
  if (!byGame) {
    byGame = new Map();
    slotCache.set(db, byGame);
  }
  let slots = byGame.get(game);
  if (slots) return slots;

  const rows = db
    .select({
      locationId: location.id,
      locationKey: location.key,
      locationName: location.name,
      mapSection: location.mapSection,
      method: encounter.method,
      pokemonId: pokemon.id,
      pokemonName: pokemon.name,
      minLevel: encounter.minLevel,
      maxLevel: encounter.maxLevel,
      rate: encounter.rate,
      evHp: pokemon.evHp,
      evAttack: pokemon.evAttack,
      evDefense: pokemon.evDefense,
      evSpeed: pokemon.evSpeed,
      evSpAttack: pokemon.evSpAttack,
      evSpDefense: pokemon.evSpDefense,
    })
    .from(encounter)
    .innerJoin(location, eq(location.id, encounter.locationId))
    .innerJoin(pokemon, eq(pokemon.id, encounter.pokemonId))
    .where(eq(encounter.game, game))
    .all();

  slots = rows.map(
    ({
      evHp,
      evAttack,
      evDefense,
      evSpeed,
      evSpAttack,
      evSpDefense,
      ...rest
    }) => ({
      ...rest,
      evs: {
        hp: evHp,
        attack: evAttack,
        defense: evDefense,
        speed: evSpeed,
        spAttack: evSpAttack,
        spDefense: evSpDefense,
      },
    }),
  );
  byGame.set(game, slots);
  return slots;
}

/**
 * Ranks wild encounter spots in `game` for EV training `stat`, excluding
 * Safari Zone and unused maps and collapsing identical dungeon rooms.
 */
export function getEvTrainingSpots(
  db: Db,
  game: Game,
  stat: Stat,
  options: { pureOnly?: boolean; method?: EvMethodFilter } = {},
): EvSpot[] {
  let byKey = rankedCache.get(db);
  if (!byKey) {
    byKey = new Map();
    rankedCache.set(db, byKey);
  }
  const key = `${game}:${stat}:${options.pureOnly ? 1 : 0}:${options.method ?? "all"}`;
  const cached = byKey.get(key);
  if (cached) return cached;
  const spots = rankEvSpots(getGameEncounterSlots(db, game), stat, options);
  byKey.set(key, spots);
  return spots;
}
