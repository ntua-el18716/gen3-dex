import { FRONTIER_FACILITIES, type FrontierFacility } from "@/db/schema";
import {
  MIN_OPEN_LEVEL,
  type LevelMode,
  type PikeTrainerRoom,
} from "@/lib/frontier";

export type FacilityEncounterMode = "wild" | PikeTrainerRoom;

export type FacilityProgress = {
  battle: number;
  streak: number;
  cleared: number;
  floor: number;
  encounter: FacilityEncounterMode;
};

export type FrontierSessionState = {
  levelMode: LevelMode;
  partyLevel: number;
  towerWins: number;
  facilities: Record<FrontierFacility, FacilityProgress>;
};

export const DEFAULT_FACILITY_PROGRESS: FacilityProgress = {
  battle: 1,
  streak: 0,
  cleared: 0,
  floor: 1,
  encounter: "wild",
};

export const EMPTY_FRONTIER_SESSION: FrontierSessionState = {
  levelMode: "50",
  partyLevel: MIN_OPEN_LEVEL,
  towerWins: 0,
  facilities: {
    tower: { ...DEFAULT_FACILITY_PROGRESS },
    dome: { ...DEFAULT_FACILITY_PROGRESS },
    palace: { ...DEFAULT_FACILITY_PROGRESS },
    arena: { ...DEFAULT_FACILITY_PROGRESS },
    factory: { ...DEFAULT_FACILITY_PROGRESS },
    pike: { ...DEFAULT_FACILITY_PROGRESS },
    pyramid: { ...DEFAULT_FACILITY_PROGRESS },
  },
};

const VALID_ENCOUNTERS = new Set<string>(["wild", "single", "hard", "double"]);

function clampInt(value: unknown, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

/** Validates saved Battle Frontier session state; malformed fields fall back safely. */
export function parseFrontierSession(raw: string | null): FrontierSessionState {
  if (!raw) return EMPTY_FRONTIER_SESSION;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return EMPTY_FRONTIER_SESSION;
    const rawFacilities =
      parsed.facilities && typeof parsed.facilities === "object"
        ? (parsed.facilities as Record<string, unknown>)
        : {};
    const facilities = { ...EMPTY_FRONTIER_SESSION.facilities };
    for (const key of FRONTIER_FACILITIES) {
      const f = rawFacilities[key];
      if (!f || typeof f !== "object") {
        facilities[key] = { ...DEFAULT_FACILITY_PROGRESS };
        continue;
      }
      const obj = f as Record<string, unknown>;
      const enc =
        typeof obj.encounter === "string" && VALID_ENCOUNTERS.has(obj.encounter)
          ? (obj.encounter as FacilityEncounterMode)
          : "wild";
      facilities[key] = {
        battle: clampInt(obj.battle, 1, 9999, 1),
        streak: clampInt(obj.streak, 0, 999, 0),
        cleared: clampInt(obj.cleared, 0, 9999, 0),
        floor: clampInt(obj.floor, 1, 7, 1),
        encounter: enc,
      };
    }
    return {
      levelMode: parsed.levelMode === "open" ? "open" : "50",
      partyLevel: clampInt(parsed.partyLevel, 50, 100, MIN_OPEN_LEVEL),
      towerWins: clampInt(parsed.towerWins, 0, 9999, 0),
      facilities,
    };
  } catch {
    return EMPTY_FRONTIER_SESSION;
  }
}

export function serializeFrontierSession(state: FrontierSessionState): string {
  return JSON.stringify(state);
}
