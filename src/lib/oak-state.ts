import { GAMES, type Game } from "@/db/schema";
import { DEFAULT_OAK_CHOICES, type OakChoices } from "@/lib/oak-challenge";

export type OakGameProgress = {
  choices: OakChoices;
  /** Independent POC checklist caught IDs (used when syncWithDex is false). */
  caught: number[];
  /** Default false: stay independent from the main Pokédex Caught tracker. */
  syncWithDex: boolean;
  /** Last viewed section ID for convenience. */
  activeSectionId: string | null;
};

export type OakChallengeState = Record<Game, OakGameProgress>;

export function emptyOakGameProgress(): OakGameProgress {
  return {
    choices: { ...DEFAULT_OAK_CHOICES },
    caught: [],
    syncWithDex: false,
    activeSectionId: null,
  };
}

export function emptyOakState(): OakChallengeState {
  return {
    ruby: emptyOakGameProgress(),
    sapphire: emptyOakGameProgress(),
    emerald: emptyOakGameProgress(),
    firered: emptyOakGameProgress(),
    leafgreen: emptyOakGameProgress(),
  };
}

function sanitizeIds(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<number>();
  for (const v of raw) {
    if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 386) {
      unique.add(v);
    }
  }
  return [...unique].sort((a, b) => a - b);
}

function sanitizeChoices(raw: unknown): OakChoices {
  const c =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const starter =
    c.starter === "grass" || c.starter === "fire" || c.starter === "water"
      ? c.starter
      : DEFAULT_OAK_CHOICES.starter;
  const fossil =
    c.fossil === "first" || c.fossil === "second"
      ? c.fossil
      : DEFAULT_OAK_CHOICES.fossil;
  const dojo =
    c.dojo === "hitmonlee" || c.dojo === "hitmonchan"
      ? c.dojo
      : DEFAULT_OAK_CHOICES.dojo;
  const eevee =
    c.eevee === "vaporeon" || c.eevee === "jolteon" || c.eevee === "flareon"
      ? c.eevee
      : DEFAULT_OAK_CHOICES.eevee;
  const latis =
    c.latis === "latias" || c.latis === "latios"
      ? c.latis
      : DEFAULT_OAK_CHOICES.latis;
  return { starter, fossil, dojo, eevee, latis };
}

export function serializeOakState(state: OakChallengeState): string {
  return JSON.stringify(state);
}

export function parseOakState(raw: string | null): OakChallengeState {
  const base = emptyOakState();
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return base;
    for (const g of GAMES) {
      const entry = parsed[g];
      if (!entry || typeof entry !== "object") continue;
      const obj = entry as Record<string, unknown>;
      base[g] = {
        choices: sanitizeChoices(obj.choices),
        caught: sanitizeIds(obj.caught),
        syncWithDex: obj.syncWithDex === true,
        activeSectionId:
          typeof obj.activeSectionId === "string" ? obj.activeSectionId : null,
      };
    }
  } catch {
    return base;
  }
  return base;
}

export function toggleOakCaughtInState(
  state: OakChallengeState,
  game: Game,
  pokemonId: number,
): OakChallengeState {
  const cur = state[game];
  const has = cur.caught.includes(pokemonId);
  const nextCaught = has
    ? cur.caught.filter((id) => id !== pokemonId)
    : [...cur.caught, pokemonId].sort((a, b) => a - b);
  return {
    ...state,
    [game]: { ...cur, caught: nextCaught },
  };
}

export function setOakBatchCaughtInState(
  state: OakChallengeState,
  game: Game,
  pokemonIds: readonly number[],
  caught: boolean,
): OakChallengeState {
  const cur = state[game];
  const set = new Set(cur.caught);
  for (const id of pokemonIds) {
    if (caught) set.add(id);
    else set.delete(id);
  }
  return {
    ...state,
    [game]: { ...cur, caught: [...set].sort((a, b) => a - b) },
  };
}

export function updateOakChoicesInState(
  state: OakChallengeState,
  game: Game,
  patch: Partial<OakChoices>,
): OakChallengeState {
  const cur = state[game];
  return {
    ...state,
    [game]: {
      ...cur,
      choices: { ...cur.choices, ...patch },
    },
  };
}

export function setOakSyncInState(
  state: OakChallengeState,
  game: Game,
  syncWithDex: boolean,
): OakChallengeState {
  const cur = state[game];
  return {
    ...state,
    [game]: { ...cur, syncWithDex },
  };
}

export function setOakActiveSectionInState(
  state: OakChallengeState,
  game: Game,
  activeSectionId: string | null,
): OakChallengeState {
  const cur = state[game];
  if (cur.activeSectionId === activeSectionId) return state;
  return {
    ...state,
    [game]: { ...cur, activeSectionId },
  };
}

export function resetOakGameInState(
  state: OakChallengeState,
  game: Game,
): OakChallengeState {
  return {
    ...state,
    [game]: {
      ...state[game],
      caught: [],
      activeSectionId: null,
    },
  };
}

/** Total independent POC entries checked across all 5 games (for backup summary). */
export function totalOakChecked(state: OakChallengeState): number {
  return GAMES.reduce((sum, g) => sum + state[g].caught.length, 0);
}
