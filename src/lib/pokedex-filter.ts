import type { PokedexEntryRow } from "@/db/queries";
import { TYPES, type EggGroup, type PokemonType } from "@/db/schema";

export type DexScope = "national" | "hoenn" | "kanto" | "obtainable";

/** The 17 real Gen 3 Pokémon types (excluding Curse's "???"). */
export const FILTERABLE_TYPES: readonly PokemonType[] = TYPES.filter(
  (t) => t !== "???",
);

export type PokedexSortKey =
  | "number"
  | "name"
  | "bst"
  | "hp"
  | "attack"
  | "defense"
  | "spAttack"
  | "spDefense"
  | "speed";

export type PokedexSortDir = "asc" | "desc";
export type GenerationFilter = 1 | 2 | 3;

export type PokedexFilter = {
  /** Match Pokémon that have every selected type (0, 1 or 2 types). */
  types: PokemonType[];
  generation: GenerationFilter | null;
  eggGroup: EggGroup | null;
  fullyEvolvedOnly: boolean;
  sort: PokedexSortKey;
  sortDir: PokedexSortDir;
};

export const DEFAULT_POKEDEX_FILTER: PokedexFilter = {
  types: [],
  generation: null,
  eggGroup: null,
  fullyEvolvedOnly: false,
  sort: "number",
  sortDir: "asc",
};

export const SORT_OPTIONS: {
  key: PokedexSortKey;
  label: string;
  shortLabel: string;
  defaultDir: PokedexSortDir;
}[] = [
  { key: "number", label: "Dex #", shortLabel: "Dex #", defaultDir: "asc" },
  { key: "name", label: "Name", shortLabel: "Name", defaultDir: "asc" },
  { key: "bst", label: "Total", shortLabel: "Total", defaultDir: "desc" },
  { key: "hp", label: "HP", shortLabel: "HP", defaultDir: "desc" },
  { key: "attack", label: "Attack", shortLabel: "Atk", defaultDir: "desc" },
  { key: "defense", label: "Defense", shortLabel: "Def", defaultDir: "desc" },
  { key: "spAttack", label: "Sp. Atk", shortLabel: "SpA", defaultDir: "desc" },
  { key: "spDefense", label: "Sp. Def", shortLabel: "SpD", defaultDir: "desc" },
  { key: "speed", label: "Speed", shortLabel: "Spe", defaultDir: "desc" },
];

export function generationOf(id: number): GenerationFilter {
  if (id <= 151) return 1;
  if (id <= 251) return 2;
  return 3;
}

/** Toggles a type in the filter, capping at 2 types (dual-type match). */
export function toggleFilterType(
  types: PokemonType[],
  type: PokemonType,
): PokemonType[] {
  if (types.includes(type)) return types.filter((t) => t !== type);
  if (types.length >= 2) return [types[1]!, type];
  return [...types, type];
}

/** Counts active filter/sort constraints for the header badge. */
export function activeFilterCount(filter: PokedexFilter): number {
  let count = filter.types.length;
  if (filter.generation !== null) count += 1;
  if (filter.eggGroup !== null) count += 1;
  if (filter.fullyEvolvedOnly) count += 1;
  if (filter.sort !== "number" || filter.sortDir !== "asc") count += 1;
  return count;
}

function statValue(
  p: PokedexEntryRow,
  sort: PokedexSortKey,
  scope: DexScope,
): number {
  switch (sort) {
    case "number":
      return scope === "hoenn" ? (p.hoennDexNumber ?? p.id) : p.id;
    case "bst":
      return p.bst;
    case "hp":
      return p.hp;
    case "attack":
      return p.attack;
    case "defense":
      return p.defense;
    case "spAttack":
      return p.spAttack;
    case "spDefense":
      return p.spDefense;
    case "speed":
      return p.speed;
    case "name":
      return 0;
  }
}

/** Applies type, generation, egg group, evolution stage and sorting. */
export function applyPokedexFilter(
  entries: readonly PokedexEntryRow[],
  filter: PokedexFilter,
  scope: DexScope,
): PokedexEntryRow[] {
  const filtered = entries.filter((p) => {
    if (filter.types.length > 0) {
      const hasAll = filter.types.every((t) => p.type1 === t || p.type2 === t);
      if (!hasAll) return false;
    }
    if (filter.generation !== null && generationOf(p.id) !== filter.generation)
      return false;
    if (
      filter.eggGroup !== null &&
      p.eggGroup1 !== filter.eggGroup &&
      p.eggGroup2 !== filter.eggGroup
    )
      return false;
    if (filter.fullyEvolvedOnly && !p.fullyEvolved) return false;
    return true;
  });

  if (filter.sort === "number" && filter.sortDir === "asc") {
    return filtered;
  }

  const sign = filter.sortDir === "asc" ? 1 : -1;
  return [...filtered].sort((a, b) => {
    if (filter.sort === "name") {
      return sign * a.name.localeCompare(b.name);
    }
    const diff =
      statValue(a, filter.sort, scope) - statValue(b, filter.sort, scope);
    if (diff !== 0) return sign * diff;
    return a.id - b.id;
  });
}
