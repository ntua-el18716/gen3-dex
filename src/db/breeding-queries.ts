import { and, asc, eq } from "drizzle-orm";

import {
  planEggMoveBreeding,
  type BreedingSpecies,
  type DirectLearn,
  type EggMoveBreedingPlan,
  type EvolutionEdge,
} from "@/lib/breeding";
import { isUnusedMap } from "@/lib/places";

import type { Db } from "./queries";
import { listSpecies } from "./team-queries";
import {
  EGG_GROUPS,
  encounter,
  evolution,
  GAMES,
  learnset,
  location,
  machine,
  move,
  pokemon,
  staticEncounter,
  type EggGroup,
  type Game,
  type PokemonType,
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
      .selectDistinct({ id: encounter.pokemonId, key: location.key })
      .from(encounter)
      .innerJoin(location, eq(location.id, encounter.locationId))
      .where(eq(encounter.game, game))
      .all()
      .filter((r) => !isUnusedMap(r.key))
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

export type EggMoveSummary = {
  id: number;
  name: string;
  type: PokemonType;
  power: number;
};

export type EggMoveSpeciesEntry = {
  id: number;
  name: string;
  type1: PokemonType;
  type2: PokemonType | null;
  eggGroup1: EggGroup;
  eggGroup2: EggGroup | null;
  /** Egg moves learnable by this species (or inherited from its pre-evo). */
  moves: EggMoveSummary[];
};

const eggMoveListCache = new WeakMap<Db, Map<Game, EggMoveSpeciesEntry[]>>();

/**
 * Every Pokémon that can inherit at least one Egg Move in `game`, sorted by
 * National Dex number. Evolved Pokémon inherit their base stage's egg moves
 * so searching "Salamence" or "Dragon Dance" finds both Bagon and Salamence.
 */
export function listEggMoveSpecies(db: Db, game: Game): EggMoveSpeciesEntry[] {
  let byGame = eggMoveListCache.get(db);
  if (!byGame) {
    byGame = new Map();
    eggMoveListCache.set(db, byGame);
  }
  const cached = byGame.get(game);
  if (cached) return cached;

  const { speciesList, evolutions } = getStaticData(db);
  const directRows = db
    .select({
      pokemonId: learnset.pokemonId,
      id: move.id,
      name: move.name,
      type: move.type,
      power: move.power,
    })
    .from(learnset)
    .innerJoin(move, eq(move.id, learnset.moveId))
    .where(and(eq(learnset.game, game), eq(learnset.method, "egg")))
    .orderBy(asc(move.name))
    .all();

  const movesBySpecies = new Map<number, Map<number, EggMoveSummary>>();
  for (const r of directRows) {
    let map = movesBySpecies.get(r.pokemonId);
    if (!map) {
      map = new Map();
      movesBySpecies.set(r.pokemonId, map);
    }
    map.set(r.id, { id: r.id, name: r.name, type: r.type, power: r.power });
  }

  // Propagate egg moves forward along evolution edges (e.g. Bagon → Shelgon → Salamence).
  let changed = true;
  while (changed) {
    changed = false;
    for (const edge of evolutions) {
      const parentMoves = movesBySpecies.get(edge.from);
      if (!parentMoves || parentMoves.size === 0) continue;
      let childMoves = movesBySpecies.get(edge.to);
      if (!childMoves) {
        childMoves = new Map();
        movesBySpecies.set(edge.to, childMoves);
      }
      for (const [mId, m] of parentMoves) {
        if (!childMoves.has(mId)) {
          childMoves.set(mId, m);
          changed = true;
        }
      }
    }
  }

  const result: EggMoveSpeciesEntry[] = speciesList
    .filter((s) => (movesBySpecies.get(s.id)?.size ?? 0) > 0)
    .sort((a, b) => a.id - b.id)
    .map((s) => ({
      id: s.id,
      name: s.name,
      type1: s.type1,
      type2: s.type2,
      eggGroup1: s.eggGroup1,
      eggGroup2: s.eggGroup2,
      moves: [...movesBySpecies.get(s.id)!.values()].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    }));

  byGame.set(game, result);
  return result;
}

export type EggGroupMember = {
  id: number;
  name: string;
  type1: PokemonType;
  type2: PokemonType | null;
  eggGroup1: EggGroup;
  eggGroup2: EggGroup | null;
  eggCycles: number;
  genderRatio: number;
};

export type EggGroupCatalogEntry = {
  group: EggGroup;
  members: EggGroupMember[];
  bridgeCount: number;
};

const eggGroupCatalogCache = new WeakMap<Db, EggGroupCatalogEntry[]>();

/** All 15 Gen 3 Egg Groups with their member species and dual-group bridge counts. */
export function listEggGroupCatalog(db: Db): EggGroupCatalogEntry[] {
  const cached = eggGroupCatalogCache.get(db);
  if (cached) return cached;

  const all = db
    .select({
      id: pokemon.id,
      name: pokemon.name,
      type1: pokemon.type1,
      type2: pokemon.type2,
      eggGroup1: pokemon.eggGroup1,
      eggGroup2: pokemon.eggGroup2,
      eggCycles: pokemon.eggCycles,
      genderRatio: pokemon.genderRatio,
    })
    .from(pokemon)
    .orderBy(asc(pokemon.id))
    .all();

  const catalog: EggGroupCatalogEntry[] = EGG_GROUPS.map((group) => {
    const members = all.filter(
      (p) => p.eggGroup1 === group || p.eggGroup2 === group,
    );
    const bridgeCount = members.filter((p) => p.eggGroup2 !== null).length;
    return { group, members, bridgeCount };
  });

  eggGroupCatalogCache.set(db, catalog);
  return catalog;
}

const speciesMapCache = new WeakMap<Db, Map<number, EggGroupMember>>();

/** Lookup map of every Gen 3 species with its Egg Groups, egg cycles, and gender ratio. */
export function getBreedingSpeciesMap(db: Db): Map<number, EggGroupMember> {
  const cached = speciesMapCache.get(db);
  if (cached) return cached;

  const map = new Map<number, EggGroupMember>();
  for (const entry of listEggGroupCatalog(db)) {
    for (const m of entry.members) map.set(m.id, m);
  }
  speciesMapCache.set(db, map);
  return map;
}

export type BreedingGoalMeta = {
  species: EggGroupMember;
  /** The species that actually hatches from the egg (e.g. Bagon for Salamence). */
  eggSpecies: EggGroupMember;
  /** All species IDs in the target's evolutionary line (plus special split mothers). */
  lineIds: number[];
  eggGroups: EggGroup[];
  canBreed: boolean;
  dittoOnly: boolean;
  /** Required held item on the mother for Gen 3 baby incense species, if any. */
  incense: string | null;
  /** Special Gen 3 breeding note (e.g. Nidoqueen → Nidoran♀ mother, Shedinja → Nincada). */
  parentNote: string | null;
  eggMoves: EggMoveSummary[];
  /** Compatible species sharing at least one breedable Egg Group (excluding self). */
  partners: EggGroupMember[];
};

const INCENSE_FOR_BABY: Record<number, string> = {
  298: "Sea Incense", // Azurill
  360: "Lax Incense", // Wynaut
};

const NIDORAN_F_ID = 29;
const NIDORAN_M_ID = 32;
const NINCADA_ID = 290;
const SHEDINJA_ID = 292;
const VOLBEAT_ID = 313;
const ILLUMISE_ID = 314;

const breedingGoalMetaCache = new WeakMap<
  Db,
  Map<string, BreedingGoalMeta | null>
>();

/**
 * Resolves everything a Breeding Goal card needs for one target Pokémon in
 * `game`: egg species, hatch cycles, Egg Groups, Incense, egg moves, and
 * compatible breeding partners.
 */
export function getBreedingGoalMeta(
  db: Db,
  pokemonId: number,
  game: Game,
): BreedingGoalMeta | null {
  let byKey = breedingGoalMetaCache.get(db);
  if (!byKey) {
    byKey = new Map();
    breedingGoalMetaCache.set(db, byKey);
  }
  const cacheKey = `${pokemonId}:${game}`;
  if (byKey.has(cacheKey)) return byKey.get(cacheKey)!;

  const catalog = listEggGroupCatalog(db);
  const allById = getBreedingSpeciesMap(db);
  const species = allById.get(pokemonId);
  if (!species) {
    byKey.set(cacheKey, null);
    return null;
  }

  const { evolutions } = getStaticData(db);
  const parentOf = new Map<number, number>();
  const childrenOf = new Map<number, number[]>();
  for (const e of evolutions) {
    if (!parentOf.has(e.to)) parentOf.set(e.to, e.from);
    const list = childrenOf.get(e.from) ?? [];
    list.push(e.to);
    childrenOf.set(e.from, list);
  }

  // Walk down to the lowest base stage that hatches from an egg.
  let base = species;
  const visited = new Set<number>([base.id]);
  while (parentOf.has(base.id)) {
    const prevId = parentOf.get(base.id)!;
    if (visited.has(prevId)) break;
    visited.add(prevId);
    const prev = allById.get(prevId);
    if (!prev) break;
    base = prev;
  }

  // Collect every species in this evolutionary line starting from `base`.
  const lineSet = new Set<number>([base.id]);
  const queue = [base.id];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const child of childrenOf.get(cur) ?? []) {
      if (!lineSet.has(child)) {
        lineSet.add(child);
        queue.push(child);
      }
    }
  }
  // Special Gen 3 gender-split mothers (Nidoran♀ -> Nidoran♂, Illumise -> Volbeat).
  if (base.id === NIDORAN_M_ID) lineSet.add(NIDORAN_F_ID);
  if (base.id === VOLBEAT_ID) lineSet.add(ILLUMISE_ID);

  // Determine the breedable parent stage for this line:
  // - Shedinja (Mineral, genderless) comes from breeding Nincada (Bug, 50/50).
  // - Nidorina/Nidoqueen (Undiscovered) come from breeding Nidoran♀ (Monster/Field).
  // - Baby Pokémon (Undiscovered) come from breeding their evolved stage (e.g. Pikachu).
  // - Nidoran♂ line & Volbeat can breed with Ditto OR via Nidoran♀ / Illumise.
  let breedingStage = species;
  let parentNote: string | null = null;

  if (species.id === SHEDINJA_ID) {
    breedingStage = allById.get(NINCADA_ID) ?? base;
    parentNote =
      "Breed Nincada (Bug group), then evolve at Lv 20 with an empty party slot & Poké Ball.";
  } else if (base.id === NIDORAN_M_ID) {
    breedingStage = allById.get(NIDORAN_F_ID) ?? species;
    parentNote =
      "Breed female Nidoran♀ with a compatible father (50% Nidoran♂), or breed directly with Ditto.";
  } else if (base.id === VOLBEAT_ID) {
    breedingStage = allById.get(ILLUMISE_ID) ?? species;
    parentNote =
      "Breed female Illumise with a compatible father (50% Volbeat), or breed directly with Ditto.";
  } else if (species.eggGroup1 === "undiscovered") {
    const lineBreedable = [...lineSet]
      .map((id) => allById.get(id))
      .find(
        (s): s is EggGroupMember =>
          s !== undefined &&
          s.eggGroup1 !== "undiscovered" &&
          s.eggGroup1 !== "ditto",
      );
    if (lineBreedable) {
      breedingStage = lineBreedable;
      if (base.id === NIDORAN_F_ID && species.id !== NIDORAN_F_ID) {
        parentNote =
          "Nidorina & Nidoqueen can't breed — use a female Nidoran♀ as the mother.";
      }
    }
  }

  const eggGroups: EggGroup[] = [
    breedingStage.eggGroup1,
    breedingStage.eggGroup2,
  ].filter(
    (g): g is EggGroup => g !== null && g !== "undiscovered" && g !== "ditto",
  );

  const canBreed = eggGroups.length > 0;
  // Genderless (255) or always-male (0) species without a female counterpart must breed with Ditto.
  const dittoOnly =
    canBreed &&
    (breedingStage.genderRatio === 255 || breedingStage.genderRatio === 0);

  // If targeting Marill/Azumarill or Wobbuffet, standard egg hatches as Marill/Wobbuffet;
  // only targeting the baby directly requires Incense.
  const eggSpecies =
    base.id === 298 && species.id !== 298
      ? (allById.get(183) ?? base)
      : base.id === 360 && species.id !== 360
        ? (allById.get(202) ?? base)
        : base;

  const incense = INCENSE_FOR_BABY[eggSpecies.id] ?? null;

  const eggMoveEntry = listEggMoveSpecies(db, game).find(
    (e) => e.id === species.id,
  );
  const eggMoves = eggMoveEntry?.moves ?? [];

  const partnerMap = new Map<number, EggGroupMember>();
  if (canBreed) {
    const ditto = allById.get(132);
    if (ditto) partnerMap.set(ditto.id, ditto);
    if (!dittoOnly) {
      for (const g of eggGroups) {
        const entry = catalog.find((c) => c.group === g);
        for (const m of entry?.members ?? []) {
          // Only species that can be male (genderRatio < 254) can father eggs.
          if (m.genderRatio < 254) partnerMap.set(m.id, m);
        }
      }
    }
  }

  const result: BreedingGoalMeta = {
    species,
    eggSpecies,
    lineIds: [...lineSet],
    eggGroups,
    canBreed,
    dittoOnly,
    incense,
    parentNote,
    eggMoves,
    partners: [...partnerMap.values()].sort((a, b) =>
      a.id === 132 ? -1 : b.id === 132 ? 1 : a.id - b.id,
    ),
  };
  byKey.set(cacheKey, result);
  return result;
}

const breedableIdsCache = new WeakMap<Db, Set<number>>();

/** Species IDs that can be obtained by breeding (including Nidoqueen, babies, Shedinja). */
export function getBreedableGoalIds(db: Db): Set<number> {
  const cached = breedableIdsCache.get(db);
  if (cached) return cached;

  const allById = getBreedingSpeciesMap(db);
  const { evolutions } = getStaticData(db);
  const adj = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    adj.set(a, [...(adj.get(a) ?? []), b]);
    adj.set(b, [...(adj.get(b) ?? []), a]);
  };
  for (const e of evolutions) link(e.from, e.to);
  link(NIDORAN_F_ID, NIDORAN_M_ID);
  link(ILLUMISE_ID, VOLBEAT_ID);

  const breedable = new Set<number>();
  const visited = new Set<number>();
  for (const s of allById.values()) {
    if (visited.has(s.id)) continue;
    const comp: EggGroupMember[] = [];
    const queue = [s.id];
    visited.add(s.id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const m = allById.get(cur);
      if (m) comp.push(m);
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    const lineCanBreed = comp.some(
      (m) => m.eggGroup1 !== "undiscovered" && m.eggGroup1 !== "ditto",
    );
    if (lineCanBreed) {
      for (const m of comp) breedable.add(m.id);
    }
  }

  breedableIdsCache.set(db, breedable);
  return breedable;
}

/** Every species to breed for. (Gen 4 leaves out forms here.) */
export function listBreedingSpecies(db: Db) {
  return listSpecies(db);
}
