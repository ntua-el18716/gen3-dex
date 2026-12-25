import { ORRE_GAMES, type OrreGame } from "@/db/schema";

/**
 * How far each Shadow Pokémon is: not caught yet (not stored), snagged, or
 * purified. By game and National Dex number, because a game never has two
 * Shadow Pokémon of one species, while the database's own ids can change when
 * it's rebuilt.
 */
export type ShadowStatus = "missing" | "snagged" | "purified";
export type ShadowTrackerState = Record<
  OrreGame,
  Record<number, Exclude<ShadowStatus, "missing">>
>;

export function emptyShadowTracker(): ShadowTrackerState {
  return { colosseum: {}, xd: {} };
}

export function shadowStatus(
  state: ShadowTrackerState,
  game: OrreGame,
  pokemonId: number,
): ShadowStatus {
  return state[game][pokemonId] ?? "missing";
}

export function withShadowStatus(
  state: ShadowTrackerState,
  game: OrreGame,
  pokemonId: number,
  status: ShadowStatus,
): ShadowTrackerState {
  const next = { ...state[game] };
  if (status === "missing") delete next[pokemonId];
  else next[pokemonId] = status;
  return { ...state, [game]: next };
}

/** What the list's button does: missing → snagged → purified → missing. */
export const NEXT_STATUS: Record<ShadowStatus, ShadowStatus> = {
  missing: "snagged",
  snagged: "purified",
  purified: "missing",
};

export type ShadowFilter = "all" | ShadowStatus;

/** How many of a game's Shadow Pokémon are caught (purified ones included). */
export function shadowProgress(
  state: ShadowTrackerState,
  game: OrreGame,
  pokemonIds: readonly number[],
) {
  const statuses = pokemonIds.map((id) => shadowStatus(state, game, id));
  const purified = statuses.filter((s) => s === "purified").length;
  return {
    total: statuses.length,
    caught: statuses.filter((s) => s !== "missing").length,
    purified,
  };
}

/** How many are marked in both games together. */
export function totalShadowsCaught(state: ShadowTrackerState): number {
  return ORRE_GAMES.reduce((n, g) => n + Object.keys(state[g]).length, 0);
}

export function serializeShadowTracker(state: ShadowTrackerState): string {
  return JSON.stringify(state);
}

/** Reads saved data; anything malformed is left out. */
export function parseShadowTracker(raw: string | null): ShadowTrackerState {
  const state = emptyShadowTracker();
  if (!raw) return state;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<string, unknown>> | null;
    for (const game of ORRE_GAMES) {
      const saved = parsed?.[game];
      if (!saved || typeof saved !== "object") continue;
      for (const [id, status] of Object.entries(saved)) {
        if (!/^[1-9]\d{0,2}$/.test(id)) continue;
        if (status === "snagged" || status === "purified")
          state[game][Number(id)] = status;
      }
    }
  } catch {
    return emptyShadowTracker();
  }
  return state;
}
