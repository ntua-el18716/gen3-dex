import { GAMES, type Game } from "@/db/schema";

export type EncounterStatus = "caught" | "gift" | "missed";
export type EncounterPlacement = "party" | "box" | "dead";

export type NuzlockeRules = {
  /** Show exact Gym Leader / Elite Four level caps. */
  hardcore: boolean;
  /** Flag species whose evolution line was already caught in this run. */
  dupesClause: boolean;
  /** Allow catching shinies even if their line is already a dupe. */
  shinyClause: boolean;
};

export const DEFAULT_NUZLOCKE_RULES: NuzlockeRules = {
  hardcore: true,
  dupesClause: true,
  shinyClause: true,
};

export type NuzlockeEncounter = {
  /** 0 = Starter, otherwise location.id from gen3.db. */
  locationId: number;
  locationName: string;
  status: EncounterStatus;
  pokemonId: number | null;
  nickname: string;
  placement: EncounterPlacement;
  shiny: boolean;
  causeOfDeath?: string;
  metAt: number;
};

export type NuzlockeRun = {
  id: string;
  name: string;
  game: Game;
  rules: NuzlockeRules;
  /** Badges earned (0–8 = Gym Badges, 9 = Elite Four, 10 = Champion). */
  badges: number;
  encounters: NuzlockeEncounter[];
  createdAt: number;
};

export type NuzlockeState = {
  runs: NuzlockeRun[];
  activeRunId: string | null;
};

export const MAX_PARTY_SIZE = 6;

export const EMPTY_NUZLOCKE_STATE: NuzlockeState = {
  runs: [],
  activeRunId: null,
};

const VALID_GAMES = new Set<string>(GAMES);
const VALID_STATUS = new Set<string>(["caught", "gift", "missed"]);
const VALID_PLACEMENT = new Set<string>(["party", "box", "dead"]);

export function createRun(
  name: string,
  game: Game,
  rules: NuzlockeRules = DEFAULT_NUZLOCKE_RULES,
  now = Date.now(),
): NuzlockeRun {
  const id = `nuz-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    name: name.trim() || "Nuzlocke Run",
    game,
    rules: { ...rules },
    badges: 0,
    encounters: [],
    createdAt: now,
  };
}

/** Active party count in a run (caught/gift Pokémon placed in party). */
export function partyMembers(run: NuzlockeRun): NuzlockeEncounter[] {
  return run.encounters.filter(
    (e) =>
      e.status !== "missed" && e.pokemonId !== null && e.placement === "party",
  );
}

export function boxedMembers(run: NuzlockeRun): NuzlockeEncounter[] {
  return run.encounters.filter(
    (e) =>
      e.status !== "missed" && e.pokemonId !== null && e.placement === "box",
  );
}

export function deadMembers(run: NuzlockeRun): NuzlockeEncounter[] {
  return run.encounters.filter(
    (e) =>
      e.status !== "missed" && e.pokemonId !== null && e.placement === "dead",
  );
}

/**
 * Adds or updates a route's encounter. Automatically sends new catches to the
 * PC Box if the 6-slot party is already full.
 */
export function upsertEncounter(
  run: NuzlockeRun,
  input: Omit<NuzlockeEncounter, "metAt"> & { metAt?: number },
): NuzlockeRun {
  const existing = run.encounters.find(
    (e) => e.locationId === input.locationId,
  );
  const otherPartyCount = run.encounters.filter(
    (e) =>
      e.locationId !== input.locationId &&
      e.status !== "missed" &&
      e.pokemonId !== null &&
      e.placement === "party",
  ).length;

  let placement: EncounterPlacement = input.placement;
  if (input.status === "missed") {
    placement = "box";
  } else if (placement === "party" && otherPartyCount >= MAX_PARTY_SIZE) {
    placement = "box";
  }

  const next: NuzlockeEncounter = {
    ...input,
    nickname: input.nickname.trim(),
    placement,
    causeOfDeath:
      placement === "dead"
        ? input.causeOfDeath?.trim() || undefined
        : undefined,
    metAt: existing?.metAt ?? input.metAt ?? Date.now(),
  };

  const encounters = existing
    ? run.encounters.map((e) => (e.locationId === input.locationId ? next : e))
    : [...run.encounters, next];

  return { ...run, encounters };
}

export function removeEncounter(
  run: NuzlockeRun,
  locationId: number,
): NuzlockeRun {
  return {
    ...run,
    encounters: run.encounters.filter((e) => e.locationId !== locationId),
  };
}

/** Moves an encounter between Party, Box, and Graveyard. */
export function moveEncounterPlacement(
  run: NuzlockeRun,
  locationId: number,
  placement: EncounterPlacement,
  causeOfDeath?: string,
): NuzlockeRun {
  const target = run.encounters.find((e) => e.locationId === locationId);
  if (!target || target.status === "missed") return run;
  if (
    placement === "party" &&
    target.placement !== "party" &&
    partyMembers(run).length >= MAX_PARTY_SIZE
  ) {
    return run;
  }
  return {
    ...run,
    encounters: run.encounters.map((e) =>
      e.locationId === locationId
        ? {
            ...e,
            placement,
            causeOfDeath:
              placement === "dead"
                ? causeOfDeath?.trim() || e.causeOfDeath
                : undefined,
          }
        : e,
    ),
  };
}

/** Swaps a boxed Pokémon into the active party and a party member into the box. */
export function swapEncounterPlacement(
  run: NuzlockeRun,
  toPartyLocationId: number,
  toBoxLocationId: number,
): NuzlockeRun {
  const incoming = run.encounters.find(
    (e) => e.locationId === toPartyLocationId,
  );
  const outgoing = run.encounters.find((e) => e.locationId === toBoxLocationId);
  if (
    !incoming ||
    !outgoing ||
    incoming.status === "missed" ||
    outgoing.status === "missed" ||
    incoming.placement !== "box" ||
    outgoing.placement !== "party"
  ) {
    return run;
  }
  return {
    ...run,
    encounters: run.encounters.map((e) => {
      if (e.locationId === toPartyLocationId) {
        return { ...e, placement: "party", causeOfDeath: undefined };
      }
      if (e.locationId === toBoxLocationId) {
        return { ...e, placement: "box", causeOfDeath: undefined };
      }
      return e;
    }),
  };
}

/** Evolves a caught Pokémon in place, keeping its nickname and met route. */
export function evolveEncounter(
  run: NuzlockeRun,
  locationId: number,
  nextPokemonId: number,
): NuzlockeRun {
  return {
    ...run,
    encounters: run.encounters.map((e) =>
      e.locationId === locationId ? { ...e, pokemonId: nextPokemonId } : e,
    ),
  };
}

/**
 * Returns the canonical evolution-family root IDs of every caught/gifted
 * Pokémon in the run (including dead ones — standard Dupes Clause).
 */
export function caughtFamilyIds(
  run: NuzlockeRun,
  familyOf: ReadonlyMap<number, number>,
  excludeLocationId?: number,
): Set<number> {
  const families = new Set<number>();
  for (const e of run.encounters) {
    if (e.locationId === excludeLocationId) continue;
    if (e.status === "missed" || e.pokemonId === null) continue;
    families.add(familyOf.get(e.pokemonId) ?? e.pokemonId);
  }
  return families;
}

export function isDupeSpecies(
  pokemonId: number,
  caughtFamilies: ReadonlySet<number>,
  familyOf: ReadonlyMap<number, number>,
): boolean {
  return caughtFamilies.has(familyOf.get(pokemonId) ?? pokemonId);
}

/** Parses persisted Nuzlocke JSON safely, ignoring corrupted entries. */
export function parseNuzlockeState(raw: string | null): NuzlockeState {
  if (!raw) return EMPTY_NUZLOCKE_STATE;
  try {
    const parsed = JSON.parse(raw) as Partial<NuzlockeState>;
    if (!parsed || !Array.isArray(parsed.runs)) return EMPTY_NUZLOCKE_STATE;
    const runs: NuzlockeRun[] = [];
    for (const r of parsed.runs) {
      if (!r || typeof r.id !== "string" || !VALID_GAMES.has(r.game)) continue;
      const encounters: NuzlockeEncounter[] = Array.isArray(r.encounters)
        ? r.encounters
            .filter(
              (e): e is NuzlockeEncounter =>
                !!e &&
                typeof e.locationId === "number" &&
                typeof e.locationName === "string" &&
                VALID_STATUS.has(e.status) &&
                VALID_PLACEMENT.has(e.placement),
            )
            .map((e) => ({
              locationId: e.locationId,
              locationName: e.locationName,
              status: e.status,
              pokemonId: typeof e.pokemonId === "number" ? e.pokemonId : null,
              nickname: typeof e.nickname === "string" ? e.nickname : "",
              placement: e.placement,
              shiny: Boolean(e.shiny),
              causeOfDeath:
                typeof e.causeOfDeath === "string" ? e.causeOfDeath : undefined,
              metAt: typeof e.metAt === "number" ? e.metAt : Date.now(),
            }))
        : [];
      runs.push({
        id: r.id,
        name: typeof r.name === "string" && r.name.trim() ? r.name : "Nuzlocke",
        game: r.game,
        rules: {
          hardcore: Boolean(r.rules?.hardcore ?? true),
          dupesClause: Boolean(r.rules?.dupesClause ?? true),
          shinyClause: Boolean(r.rules?.shinyClause ?? true),
        },
        badges:
          typeof r.badges === "number"
            ? Math.max(0, Math.min(10, Math.floor(r.badges)))
            : 0,
        encounters,
        createdAt: typeof r.createdAt === "number" ? r.createdAt : Date.now(),
      });
    }
    const activeRunId =
      typeof parsed.activeRunId === "string" &&
      runs.some((r) => r.id === parsed.activeRunId)
        ? parsed.activeRunId
        : (runs[0]?.id ?? null);
    return { runs, activeRunId };
  } catch {
    return EMPTY_NUZLOCKE_STATE;
  }
}

export function serializeNuzlockeState(state: NuzlockeState): string {
  return JSON.stringify(state);
}
