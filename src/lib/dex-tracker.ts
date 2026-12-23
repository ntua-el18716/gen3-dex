import { GAMES, type Game } from "@/db/schema";
import { MAX_DEX_ID } from "@/lib/app-info";

export const DEX_TRACKER_VERSION = 1;

/** Tracked by species (National Dex number); a form counts as its species. */
export type GameDexProgress = {
  /** Sorted unique National Dex numbers (1–MAX_DEX_ID) caught in this game. */
  caught: number[];
  /** Sorted unique National Dex numbers (1–MAX_DEX_ID) caught as Shiny in this game (subset of `caught`). */
  shiny: number[];
};

export type DexTrackerState = Record<Game, GameDexProgress>;

export function emptyDexTracker(): DexTrackerState {
  return Object.fromEntries(
    GAMES.map((g) => [g, { caught: [], shiny: [] }]),
  ) as unknown as DexTrackerState;
}

function sanitizeIds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<number>();
  for (const v of raw) {
    if (
      typeof v === "number" &&
      Number.isInteger(v) &&
      v >= 1 &&
      v <= MAX_DEX_ID
    ) {
      valid.add(v);
    }
  }
  return [...valid].sort((a, b) => a - b);
}

/** Parses saved tracker JSON, dropping invalid entries and enforcing shiny ⊆ caught. */
export function parseDexTracker(raw: string | null): DexTrackerState {
  const empty = emptyDexTracker();
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as {
      version?: number;
      games?: Partial<Record<Game, { caught?: unknown; shiny?: unknown }>>;
    };
    if (!parsed || typeof parsed !== "object" || !parsed.games) return empty;
    const out = emptyDexTracker();
    for (const g of GAMES) {
      const entry = parsed.games[g];
      if (!entry || typeof entry !== "object") continue;
      const shiny = sanitizeIds(entry.shiny);
      const caughtSet = new Set([...sanitizeIds(entry.caught), ...shiny]);
      out[g] = {
        caught: [...caughtSet].sort((a, b) => a - b),
        shiny,
      };
    }
    return out;
  } catch {
    return empty;
  }
}

export function serializeDexTracker(state: DexTrackerState): string {
  return JSON.stringify({ version: DEX_TRACKER_VERSION, games: state });
}

function insertSorted(list: number[], id: number): number[] {
  if (list.includes(id)) return list;
  return [...list, id].sort((a, b) => a - b);
}

function removeId(list: number[], id: number): number[] {
  if (!list.includes(id)) return list;
  return list.filter((x) => x !== id);
}

/**
 * Toggles caught status for `pokemonId` in `game`.
 * Unmarking caught also clears shiny for that game so shiny stays a subset of caught.
 */
export function toggleCaughtInState(
  state: DexTrackerState,
  game: Game,
  pokemonId: number,
): DexTrackerState {
  if (pokemonId < 1 || pokemonId > MAX_DEX_ID) return state;
  const cur = state[game];
  const had = cur.caught.includes(pokemonId);
  return {
    ...state,
    [game]: had
      ? {
          caught: removeId(cur.caught, pokemonId),
          shiny: removeId(cur.shiny, pokemonId),
        }
      : {
          caught: insertSorted(cur.caught, pokemonId),
          shiny: cur.shiny,
        },
  };
}

/**
 * Toggles shiny status for `pokemonId` in `game`.
 * Marking a Pokémon shiny automatically marks it caught too.
 */
export function toggleShinyInState(
  state: DexTrackerState,
  game: Game,
  pokemonId: number,
): DexTrackerState {
  if (pokemonId < 1 || pokemonId > MAX_DEX_ID) return state;
  const cur = state[game];
  const had = cur.shiny.includes(pokemonId);
  return {
    ...state,
    [game]: had
      ? {
          caught: cur.caught,
          shiny: removeId(cur.shiny, pokemonId),
        }
      : {
          caught: insertSorted(cur.caught, pokemonId),
          shiny: insertSorted(cur.shiny, pokemonId),
        },
  };
}

/** Union of caught/shiny IDs across all five games (Living Dex mode). */
export function livingDexSets(state: DexTrackerState): {
  caught: Set<number>;
  shiny: Set<number>;
} {
  const caught = new Set<number>();
  const shiny = new Set<number>();
  for (const g of GAMES) {
    for (const id of state[g].caught) caught.add(id);
    for (const id of state[g].shiny) shiny.add(id);
  }
  return { caught, shiny };
}

export type DexProgress = {
  caught: number;
  shiny: number;
  total: number;
  percent: number;
};

/** Counts caught & shiny Pokémon within a set of target dex IDs (e.g. a regional Dex). */
export function dexProgress(
  caughtSet: ReadonlySet<number>,
  shinySet: ReadonlySet<number>,
  scopeIds: readonly number[],
): DexProgress {
  let caught = 0;
  let shiny = 0;
  for (const id of scopeIds) {
    if (caughtSet.has(id)) caught++;
    if (shinySet.has(id)) shiny++;
  }
  const total = scopeIds.length;
  return {
    caught,
    shiny,
    total,
    percent: total === 0 ? 0 : Math.round((caught / total) * 100),
  };
}
