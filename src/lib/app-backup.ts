import {
  parseBreedingGoals,
  parseSavedBreeders,
  serializeBreedingGoals,
  serializeSavedBreeders,
  type BreedingGoal,
  type SavedBreeder,
} from "./breeding-goals";
import {
  parseDexTracker,
  serializeDexTracker,
  type DexTrackerState,
} from "./dex-tracker";
import {
  parseFrontierSymbols,
  serializeFrontierSymbols,
  type FrontierSymbolsState,
} from "./frontier-symbols";
import {
  parseNuzlockeState,
  serializeNuzlockeState,
  type NuzlockeState,
} from "./nuzlocke";
import { parseTeams, serializeTeams, type Team } from "./teams";

export type AppBackupData = {
  teams: Team[];
  dexTracker: DexTrackerState;
  nuzlocke: NuzlockeState;
  frontierSymbols: FrontierSymbolsState;
  breedingGoals?: BreedingGoal[];
  savedBreeders?: SavedBreeder[];
};

type BackupEnvelope = {
  app: "gen3-companion";
  version: 1;
  exportedAt: string;
  teams: unknown;
  dexTracker: unknown;
  nuzlocke: unknown;
  frontierSymbols: unknown;
  breedingGoals?: unknown;
  savedBreeders?: unknown;
};

/** Serializes all user progress (teams, caught/shiny dex, Nuzlocke runs, Frontier symbols, breeding goals & box) as one JSON backup. */
export function serializeAppBackup(
  data: AppBackupData,
  now = new Date(),
): string {
  const envelope: BackupEnvelope = {
    app: "gen3-companion",
    version: 1,
    exportedAt: now.toISOString(),
    teams: JSON.parse(serializeTeams(data.teams)),
    dexTracker: JSON.parse(serializeDexTracker(data.dexTracker)),
    nuzlocke: JSON.parse(serializeNuzlockeState(data.nuzlocke)),
    frontierSymbols: JSON.parse(serializeFrontierSymbols(data.frontierSymbols)),
    breedingGoals: JSON.parse(serializeBreedingGoals(data.breedingGoals ?? [])),
    savedBreeders: JSON.parse(serializeSavedBreeders(data.savedBreeders ?? [])),
  };
  return JSON.stringify(envelope, null, 2);
}

/**
 * Validates and parses an app backup string. Returns null if the text is not
 * a valid gen3-companion backup document.
 */
export function parseAppBackup(raw: string): AppBackupData | null {
  try {
    const parsed = JSON.parse(raw) as Partial<BackupEnvelope>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      parsed.app !== "gen3-companion" ||
      parsed.version !== 1
    ) {
      return null;
    }
    return {
      teams: parseTeams(
        parsed.teams !== undefined ? JSON.stringify(parsed.teams) : null,
      ),
      dexTracker: parseDexTracker(
        parsed.dexTracker !== undefined
          ? JSON.stringify(parsed.dexTracker)
          : null,
      ),
      nuzlocke: parseNuzlockeState(
        parsed.nuzlocke !== undefined ? JSON.stringify(parsed.nuzlocke) : null,
      ),
      frontierSymbols: parseFrontierSymbols(
        parsed.frontierSymbols !== undefined
          ? JSON.stringify(parsed.frontierSymbols)
          : null,
      ),
      breedingGoals: parseBreedingGoals(
        parsed.breedingGoals !== undefined
          ? JSON.stringify(parsed.breedingGoals)
          : null,
      ),
      savedBreeders: parseSavedBreeders(
        parsed.savedBreeders !== undefined
          ? JSON.stringify(parsed.savedBreeders)
          : null,
      ),
    };
  } catch {
    return null;
  }
}
