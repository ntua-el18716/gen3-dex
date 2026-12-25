import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import type { Db } from "./queries";
import {
  evolution,
  item,
  move,
  ORRE_GAMES,
  pokemon,
  shadowBattle,
  shadowPokemon,
  type OrreGame,
} from "./schema";

const LIST_COLUMNS = {
  id: shadowPokemon.id,
  game: shadowPokemon.game,
  pokemonId: shadowPokemon.pokemonId,
  name: pokemon.name,
  type1: pokemon.type1,
  type2: pokemon.type2,
  level: shadowPokemon.level,
  battleLevel: shadowPokemon.battleLevel,
  heartGauge: shadowPokemon.heartGauge,
  catchRate: shadowPokemon.catchRate,
  shadowMoves: shadowPokemon.shadowMoves,
  places: shadowPokemon.places,
};

/** Splits the columns that hold several names. */
const withLists = <T extends { shadowMoves: string; places: string }>(
  s: T,
) => ({
  ...s,
  shadowMoves: s.shadowMoves.split("|"),
  places: s.places.split("|"),
});

/** Every Shadow Pokémon of a GameCube game with its first trainer, in story order. */
export function listShadowPokemon(db: Db, game: OrreGame) {
  return db
    .select({
      ...LIST_COLUMNS,
      trainerClass: shadowBattle.trainerClass,
      trainerName: shadowBattle.trainerName,
    })
    .from(shadowPokemon)
    .innerJoin(pokemon, eq(pokemon.id, shadowPokemon.pokemonId))
    .innerJoin(
      shadowBattle,
      and(
        eq(shadowBattle.shadowId, shadowPokemon.id),
        eq(shadowBattle.battle, 1),
      ),
    )
    .where(eq(shadowPokemon.game, game))
    .orderBy(asc(shadowPokemon.id))
    .all()
    .map(withLists);
}

export type ShadowListItem = ReturnType<typeof listShadowPokemon>[number];

/** One Shadow Pokémon with all its battles, or undefined. */
export function getShadowPokemon(db: Db, id: number) {
  const shadow = db
    .select({
      ...LIST_COLUMNS,
      usualCatchRate: pokemon.catchRate,
      baseHp: pokemon.hp,
    })
    .from(shadowPokemon)
    .innerJoin(pokemon, eq(pokemon.id, shadowPokemon.pokemonId))
    .where(eq(shadowPokemon.id, id))
    .get();
  if (!shadow) return undefined;

  const m1 = alias(move, "m1");
  const m2 = alias(move, "m2");
  const m3 = alias(move, "m3");
  const m4 = alias(move, "m4");
  const columns = <I, N, T>(m: { id: I; name: N; type: T }) => ({
    id: m.id,
    name: m.name,
    type: m.type,
  });
  const battles = db
    .select({
      battle: shadowBattle.battle,
      trainerClass: shadowBattle.trainerClass,
      trainerName: shadowBattle.trainerName,
      itemId: shadowBattle.heldItemId,
      item: item.name,
      move1: columns(m1),
      move2: columns(m2),
      move3: columns(m3),
      move4: columns(m4),
    })
    .from(shadowBattle)
    .leftJoin(item, eq(item.id, shadowBattle.heldItemId))
    .innerJoin(m1, eq(m1.id, shadowBattle.move1Id))
    .innerJoin(m2, eq(m2.id, shadowBattle.move2Id))
    .innerJoin(m3, eq(m3.id, shadowBattle.move3Id))
    .innerJoin(m4, eq(m4.id, shadowBattle.move4Id))
    .where(eq(shadowBattle.shadowId, id))
    .orderBy(asc(shadowBattle.battle))
    .all()
    .map(({ move1, move2, move3, move4, ...b }) => ({
      ...b,
      moves: [move1, move2, move3, move4],
    }));
  return { ...withLists(shadow), battles };
}

export type ShadowDetail = NonNullable<ReturnType<typeof getShadowPokemon>>;

/** The games in which a species is a Shadow Pokémon, with where. */
export function getShadowsOf(db: Db, pokemonId: number) {
  return ORRE_GAMES.flatMap((game) =>
    listShadowPokemon(db, game).filter((s) => s.pokemonId === pokemonId),
  );
}

/** These species and everything they can evolve into. */
export function withEvolutions(
  db: Db,
  pokemonIds: readonly number[],
): Set<number> {
  const steps = db
    .select({ from: evolution.fromPokemonId, to: evolution.toPokemonId })
    .from(evolution)
    .all();
  // A set also visits what's added while it's being read.
  const found = new Set(pokemonIds);
  for (const id of found)
    for (const s of steps) if (s.from === id) found.add(s.to);
  return found;
}
