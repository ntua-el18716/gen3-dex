import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

import type { Db } from "./queries";
import {
  item,
  move,
  orreTrainer,
  orreTrainerMon,
  pokemon,
  shadowPokemon,
  type OrreGame,
} from "./schema";

/** Every trainer of a GameCube game's teams page, in its order, with teams. */
export function listOrreTeams(db: Db, game: OrreGame) {
  const m1 = alias(move, "m1");
  const m2 = alias(move, "m2");
  const m3 = alias(move, "m3");
  const m4 = alias(move, "m4");
  const columns = <I, N, T>(m: { id: I; name: N; type: T }) => ({
    id: m.id,
    name: m.name,
    type: m.type,
  });
  const rows = db
    .select({
      trainer: orreTrainer,
      slot: orreTrainerMon.slot,
      pokemonId: orreTrainerMon.pokemonId,
      name: pokemon.name,
      type1: pokemon.type1,
      type2: pokemon.type2,
      level: orreTrainerMon.level,
      itemId: orreTrainerMon.heldItemId,
      item: item.name,
      move1: columns(m1),
      move2: columns(m2),
      move3: columns(m3),
      move4: columns(m4),
      shadow: {
        id: shadowPokemon.id,
        level: shadowPokemon.level,
        moves: shadowPokemon.shadowMoves,
      },
    })
    .from(orreTrainerMon)
    .innerJoin(orreTrainer, eq(orreTrainer.id, orreTrainerMon.trainerId))
    .innerJoin(pokemon, eq(pokemon.id, orreTrainerMon.pokemonId))
    .leftJoin(item, eq(item.id, orreTrainerMon.heldItemId))
    .innerJoin(m1, eq(m1.id, orreTrainerMon.move1Id))
    .leftJoin(m2, eq(m2.id, orreTrainerMon.move2Id))
    .leftJoin(m3, eq(m3.id, orreTrainerMon.move3Id))
    .leftJoin(m4, eq(m4.id, orreTrainerMon.move4Id))
    .leftJoin(
      shadowPokemon,
      and(
        eq(shadowPokemon.id, orreTrainerMon.shadowId),
        eq(shadowPokemon.game, game),
      ),
    )
    .where(eq(orreTrainer.game, game))
    .orderBy(asc(orreTrainer.id), asc(orreTrainerMon.slot))
    .all()
    .map(({ trainer, move1, move2, move3, move4, shadow, ...mon }) => ({
      trainer,
      mon: {
        ...mon,
        moves: [move1, move2, move3, move4].filter((m) => m !== null),
        shadow: shadow && { ...shadow, moves: shadow.moves.split("|") },
      },
    }));

  const teams = new Map<
    number,
    (typeof rows)[number]["trainer"] & { team: (typeof rows)[number]["mon"][] }
  >();
  for (const { trainer, mon } of rows) {
    const known = teams.get(trainer.id);
    if (known) known.team.push(mon);
    else teams.set(trainer.id, { ...trainer, team: [mon] });
  }
  return [...teams.values()];
}

export type OrreTeam = ReturnType<typeof listOrreTeams>[number];
export type OrreTeamMon = OrreTeam["team"][number];
