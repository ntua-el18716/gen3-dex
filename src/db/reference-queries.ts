import { and, asc, eq, inArray, or } from "drizzle-orm";

import { GAME_INFO } from "@/lib/games";

import type { Db } from "./queries";
import {
  ability,
  encounter,
  evolution,
  item,
  itemLocation,
  learnset,
  LEARN_METHODS,
  location,
  machine,
  move,
  moveTutor,
  pokemon,
  staticEncounter,
  wildHeldItem,
  type CostUnit,
  type Game,
  type ItemLocationKind,
  type LearnMethod,
} from "./schema";

const mon = {
  pokemonId: pokemon.id,
  name: pokemon.name,
  type1: pokemon.type1,
  type2: pokemon.type2,
};

const KIND_ORDER: Record<ItemLocationKind, number> = {
  gift: 0,
  find: 1,
  hidden: 2,
  prize: 3,
  bp: 4,
  shop: 5,
};

export type ItemObtainEntry = {
  id: number;
  locationId: number;
  locationName: string;
  kind: ItemLocationKind;
  count: number;
  cost: number | null;
  costUnit: CostUnit | null;
  note: string | null;
  /** True when `/places/[id]` has wild or one-time Pokémon encounters for this place. */
  hasPlacePage: boolean;
};

export type MoveTutorEntry = {
  id: number;
  locationId: number;
  locationName: string;
  repeatable: boolean;
  cost: number | null;
  costUnit: CostUnit | null;
  note: string | null;
  hasPlacePage: boolean;
};

/** Checks which of `locationIds` have encounters or static encounters in `game`. */
function placePageIds(db: Db, game: Game, locationIds: number[]): Set<number> {
  if (locationIds.length === 0) return new Set();
  const unique = [...new Set(locationIds)];
  const wild = db
    .select({ id: encounter.locationId })
    .from(encounter)
    .where(and(eq(encounter.game, game), inArray(encounter.locationId, unique)))
    .all();
  const statics = db
    .select({ id: staticEncounter.locationId })
    .from(staticEncounter)
    .where(
      and(
        eq(staticEncounter.game, game),
        inArray(staticEncounter.locationId, unique),
      ),
    )
    .all();
  const out = new Set<number>();
  for (const r of wild) out.add(r.id);
  for (const r of statics) if (r.id !== null) out.add(r.id);
  return out;
}

/** Where an item (including TMs and HMs) is found/bought/gifted in one game. */
export function getItemLocations(
  db: Db,
  itemId: number,
  game: Game,
): ItemObtainEntry[] {
  const rows = db
    .select({
      id: itemLocation.id,
      locationId: itemLocation.locationId,
      locationName: location.name,
      kind: itemLocation.kind,
      count: itemLocation.count,
      cost: itemLocation.cost,
      costUnit: itemLocation.costUnit,
      note: itemLocation.note,
    })
    .from(itemLocation)
    .innerJoin(location, eq(location.id, itemLocation.locationId))
    .where(and(eq(itemLocation.itemId, itemId), eq(itemLocation.game, game)))
    .all();
  const linked = placePageIds(
    db,
    game,
    rows.map((r) => r.locationId),
  );
  return rows
    .map((r) => ({ ...r, hasPlacePage: linked.has(r.locationId) }))
    .sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        a.locationName.localeCompare(b.locationName),
    );
}

/** Move Tutor locations for a move in one game. */
export function getMoveTutors(
  db: Db,
  moveId: number,
  game: Game,
): MoveTutorEntry[] {
  const rows = db
    .select({
      id: moveTutor.id,
      locationId: moveTutor.locationId,
      locationName: location.name,
      repeatable: moveTutor.repeatable,
      cost: moveTutor.cost,
      costUnit: moveTutor.costUnit,
      note: moveTutor.note,
    })
    .from(moveTutor)
    .innerJoin(location, eq(location.id, moveTutor.locationId))
    .where(and(eq(moveTutor.moveId, moveId), eq(moveTutor.game, game)))
    .all();
  const linked = placePageIds(
    db,
    game,
    rows.map((r) => r.locationId),
  );
  return rows
    .map((r) => ({ ...r, hasPlacePage: linked.has(r.locationId) }))
    .sort(
      (a, b) =>
        Number(b.repeatable) - Number(a.repeatable) ||
        a.locationName.localeCompare(b.locationName),
    );
}

/** Quick lookup of TM/HM and Move Tutor locations for a move (used in expanded Pokémon move rows). */
export function getMoveObtainInfo(db: Db, moveId: number, game: Game) {
  const tm = db
    .select({ label: machine.label })
    .from(machine)
    .where(eq(machine.moveId, moveId))
    .get();
  const tmItem = tm
    ? db
        .select({ id: item.id })
        .from(item)
        .where(and(eq(item.pocket, "tms-hms"), eq(item.name, tm.label)))
        .get()
    : undefined;
  return {
    machine: tm?.label ?? null,
    machineItemId: tmItem?.id ?? null,
    machineLocations: tmItem ? getItemLocations(db, tmItem.id, game) : [],
    tutors: getMoveTutors(db, moveId, game),
  };
}

/**
 * A move, with the TM/HM that teaches it and every Pokémon that learns it in
 * one game, per learn method. Egg moves are also listed under the Pokémon's
 * later stages (with `from`), as on the Pokémon page: the games list them
 * under the first stage only, but it keeps them when it evolves.
 */
export function getMove(db: Db, id: number, game: Game) {
  const row = db.select().from(move).where(eq(move.id, id)).get();
  if (!row) return null;
  const tm = db
    .select({ label: machine.label })
    .from(machine)
    .where(eq(machine.moveId, id))
    .get();
  const tmItem = tm
    ? db
        .select({ id: item.id })
        .from(item)
        .where(and(eq(item.pocket, "tms-hms"), eq(item.name, tm.label)))
        .get()
    : undefined;
  const machineLocations = tmItem ? getItemLocations(db, tmItem.id, game) : [];
  const tutors = getMoveTutors(db, id, game);
  const rows = db
    .select({ ...mon, method: learnset.method, level: learnset.level })
    .from(learnset)
    .innerJoin(pokemon, eq(pokemon.id, learnset.pokemonId))
    .where(and(eq(learnset.moveId, id), eq(learnset.game, game)))
    .orderBy(asc(learnset.level), asc(pokemon.id))
    .all();

  type Learner = (typeof rows)[number] & { from: string | null };
  const sections = LEARN_METHODS.map((method) => {
    const learners: Learner[] = [];
    for (const r of rows.filter((r) => r.method === method)) {
      // A move learned at several levels shows once, at the first.
      if (!learners.some((l) => l.pokemonId === r.pokemonId))
        learners.push({ ...r, from: null });
    }
    if (method === "egg") {
      const steps = db
        .select({ from: evolution.fromPokemonId, to: evolution.toPokemonId })
        .from(evolution)
        .all();
      for (let i = 0; i < learners.length; i++) {
        const parent = learners[i]!;
        for (const step of steps.filter((s) => s.from === parent.pokemonId)) {
          if (learners.some((l) => l.pokemonId === step.to)) continue;
          const child = db
            .select(mon)
            .from(pokemon)
            .where(eq(pokemon.id, step.to))
            .get();
          if (child)
            learners.push({
              ...child,
              method,
              level: 0,
              from: parent.from ?? parent.name,
            });
        }
      }
    }
    const byOrder = (a: Learner, b: Learner) =>
      method === "level"
        ? a.level - b.level || a.pokemonId - b.pokemonId
        : a.pokemonId - b.pokemonId;
    return { method: method as LearnMethod, learners: learners.sort(byOrder) };
  }).filter((s) => s.learners.length > 0);

  return {
    ...row,
    machine: tm?.label ?? null,
    machineItemId: tmItem?.id ?? null,
    machineLocations,
    tutors,
    sections,
  };
}

/**
 * An ability and every Pokémon that can have it (Gen 3: one or two per
 * species), with the species' other ability if it has two.
 */
export function getAbility(db: Db, id: number) {
  const row = db.select().from(ability).where(eq(ability.id, id)).get();
  if (!row) return null;
  const names = new Map(
    db
      .select({ id: ability.id, name: ability.name })
      .from(ability)
      .all()
      .map((a) => [a.id, a.name]),
  );
  const pokemonRows = db
    .select({
      ...mon,
      ability1Id: pokemon.ability1Id,
      ability2Id: pokemon.ability2Id,
    })
    .from(pokemon)
    .where(or(eq(pokemon.ability1Id, id), eq(pokemon.ability2Id, id)))
    .orderBy(asc(pokemon.id))
    .all()
    .map(({ ability1Id, ability2Id, ...p }) => {
      const otherId = ability1Id === id ? ability2Id : ability1Id;
      return {
        ...p,
        /** The species' other ability, or null if this is its only one. */
        other:
          otherId !== null && otherId !== id
            ? (names.get(otherId) ?? null)
            : null,
      };
    });
  return { ...row, pokemon: pokemonRows };
}

/**
 * An item: the move it teaches if it's a TM/HM, and the wild Pokémon that
 * may hold it in the game's version group (common 50%, rare 5%).
 */
export function getItem(db: Db, id: number, game: Game) {
  const row = db.select().from(item).where(eq(item.id, id)).get();
  if (!row) return null;
  const teaches =
    row.pocket === "tms-hms"
      ? (db
          .select({ id: move.id, name: move.name, type: move.type })
          .from(machine)
          .innerJoin(move, eq(move.id, machine.moveId))
          .where(eq(machine.label, row.name))
          .get() ?? null)
      : null;
  const heldBy = db
    .select({ ...mon, rarity: wildHeldItem.rarity })
    .from(wildHeldItem)
    .innerJoin(pokemon, eq(pokemon.id, wildHeldItem.pokemonId))
    .where(
      and(
        eq(wildHeldItem.itemId, id),
        eq(wildHeldItem.versionGroup, GAME_INFO[game].versionGroup),
      ),
    )
    .orderBy(asc(pokemon.id))
    .all();
  const locations = getItemLocations(db, id, game);
  return { ...row, teaches, heldBy, locations };
}

export type MoveDetail = NonNullable<ReturnType<typeof getMove>>;
export type AbilityDetail = NonNullable<ReturnType<typeof getAbility>>;
export type ItemDetail = NonNullable<ReturnType<typeof getItem>>;

/** Every move, ability and item by name, for the reference index. */
export function listReference(db: Db) {
  const machines = db
    .select({
      label: machine.label,
      moveId: machine.moveId,
      moveName: move.name,
    })
    .from(machine)
    .innerJoin(move, eq(move.id, machine.moveId))
    .all();
  const machineByMoveId = new Map(machines.map((m) => [m.moveId, m.label]));
  const moveByMachineLabel = new Map(
    machines.map((m) => [m.label, m.moveName]),
  );

  return {
    moves: db
      .select({
        id: move.id,
        name: move.name,
        type: move.type,
        power: move.power,
      })
      .from(move)
      .orderBy(asc(move.name))
      .all()
      .map((m) => ({
        ...m,
        machine: machineByMoveId.get(m.id) ?? null,
      })),
    abilities: db
      .select({
        id: ability.id,
        name: ability.name,
        description: ability.description,
      })
      .from(ability)
      .orderBy(asc(ability.name))
      .all()
      // pret's ABILITY_NONE placeholder ("-------").
      .filter((a) => /\w/.test(a.name)),
    items: db
      .select({
        id: item.id,
        name: item.name,
        pocket: item.pocket,
        holdEffect: item.holdEffect,
      })
      .from(item)
      .orderBy(asc(item.name))
      .all()
      .filter((i) => i.pocket !== null && /\w/.test(i.name))
      .map((i) => ({
        ...i,
        teaches:
          i.pocket === "tms-hms"
            ? (moveByMachineLabel.get(i.name) ?? null)
            : null,
      })),
  };
}

/** Resolves pret item keys (e.g. `ITEM_KELPSY_BERRY`) to their `gen3.db` item IDs. */
export function getItemIdsByKeys(
  db: Db,
  keys: readonly string[],
): Map<string, number> {
  if (keys.length === 0) return new Map();
  const rows = db
    .select({ id: item.id, key: item.key })
    .from(item)
    .where(inArray(item.key, [...keys]))
    .all();
  return new Map(rows.map((r) => [r.key, r.id]));
}
