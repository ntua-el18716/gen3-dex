import type { PokemonType } from "@/db/schema";

export type DamageClass = "physical" | "special" | "status";

/**
 * In Gen 3 a move's damage class comes from its type, not the move itself
 * (the per-move split arrived in Gen 4). So Shadow Ball is physical and
 * Crunch is special.
 */
export const GEN3_PHYSICAL_TYPES: readonly PokemonType[] = [
  "normal",
  "fighting",
  "flying",
  "poison",
  "ground",
  "rock",
  "bug",
  "ghost",
  "steel",
];

export const GEN3_SPECIAL_TYPES: readonly PokemonType[] = [
  "fire",
  "water",
  "grass",
  "electric",
  "psychic",
  "ice",
  "dragon",
  "dark",
];

const SPECIAL_TYPES: ReadonlySet<PokemonType> = new Set(GEN3_SPECIAL_TYPES);

export function damageClass(move: {
  type: PokemonType;
  power: number;
}): DamageClass {
  if (move.power === 0) return "status";
  return SPECIAL_TYPES.has(move.type) ? "special" : "physical";
}
