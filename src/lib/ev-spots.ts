import type { EncounterMethod, Stat } from "@/db/schema";
import { isUnusedMap } from "@/lib/places";

export type EvMethodFilter =
  "all" | "grass" | "surf" | "fishing" | "rock-smash";

export type EvBonus = 1 | 2 | 4;

export type EvYields = Record<Stat, number>;

export type RawEncounterSlot = {
  locationId: number;
  locationKey: string;
  locationName: string;
  mapSection: string;
  method: EncounterMethod;
  pokemonId: number;
  pokemonName: string;
  minLevel: number;
  maxLevel: number;
  rate: number;
  evs: EvYields;
};

export type EvSpotMon = {
  pokemonId: number;
  name: string;
  /** Summed encounter rate (%) across all slots at this spot. */
  rate: number;
  /** Full base EV yields across all 6 stats when KO'd. */
  evs: EvYields;
  /** EVs yielded in the chosen stat. */
  targetEvs: number;
  /** Total EVs yielded in other stats (0 means safe to KO without unwanted EVs). */
  otherEvs: number;
  minLevel: number;
  maxLevel: number;
};

export type EvSpot = {
  locationId: number;
  name: string;
  mapSection: string;
  /** Number of rooms in the same area sharing this exact encounter table. */
  roomCount: number;
  method: EncounterMethod;
  /** Expected target-stat EVs per wild encounter (at 1× bonus). */
  expectedEvs: number;
  /** % of encounters that yield ONLY the target stat (zero unwanted EVs). */
  pureChance: number;
  /** % of encounters that yield at least 1 EV in the target stat. */
  targetChance: number;
  /** True when every encounter at this spot yields ONLY the target stat. */
  isPure: boolean;
  minLevel: number;
  maxLevel: number;
  mons: EvSpotMon[];
};

/** Safari Zone encounters can't be battled, so they never award EVs. */
const NO_BATTLE_MAP_SECTIONS = new Set([
  "MAPSEC_SAFARI_ZONE",
  "MAPSEC_KANTO_SAFARI_ZONE",
]);

export function matchesMethodFilter(
  method: EncounterMethod,
  filter: EvMethodFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "fishing") {
    return (
      method === "old-rod" || method === "good-rod" || method === "super-rod"
    );
  }
  return method === filter;
}

/**
 * Expected encounters needed to reach `targetEvs` (default 252), given base
 * `expectedEvs` per encounter and an EV bonus multiplier (1×, 2× Macho Brace
 * or Pokérus, 4× both).
 */
export function encountersForEvs(
  expectedEvs: number,
  bonus: EvBonus = 1,
  targetEvs = 252,
): number {
  if (expectedEvs <= 0) return Infinity;
  return Math.ceil(targetEvs / (expectedEvs * bonus));
}

/**
 * Common name for a group of identical dungeon rooms (e.g. "Magma Hideout 1F"
 * and "Magma Hideout 2F 1R" → "Magma Hideout").
 */
function sharedRoomPrefix(names: string[]): string {
  if (names.length === 1) return names[0]!;
  const split = names.map((n) => n.split(" "));
  const first = split[0]!;
  const common: string[] = [];
  for (let i = 0; i < first.length; i++) {
    const word = first[i]!;
    if (split.every((parts) => parts[i] === word)) common.push(word);
    else break;
  }
  return common.length > 0 ? common.join(" ") : first.join(" ");
}

/**
 * Ranks wild encounter spots for EV training `stat`.
 *
 * Excludes Safari Zone (no battles), unused maps, and Feebas spot overlays.
 * Collapses multiple rooms of the same dungeon/area that share an identical
 * encounter table into a single entry (with `roomCount`).
 */
export function rankEvSpots(
  slots: RawEncounterSlot[],
  stat: Stat,
  options: { pureOnly?: boolean; method?: EvMethodFilter } = {},
): EvSpot[] {
  const { pureOnly = false, method = "all" } = options;

  // Group slots by (locationId, method).
  const bySpot = new Map<string, RawEncounterSlot[]>();
  for (const s of slots) {
    if (s.method === "feebas-spots") continue;
    if (isUnusedMap(s.locationKey)) continue;
    if (NO_BATTLE_MAP_SECTIONS.has(s.mapSection)) continue;
    if (!matchesMethodFilter(s.method, method)) continue;
    const key = `${s.locationId}:${s.method}`;
    const list = bySpot.get(key);
    if (list) list.push(s);
    else bySpot.set(key, [s]);
  }

  type BuiltSpot = EvSpot & { signature: string };
  const built: BuiltSpot[] = [];

  for (const spotSlots of bySpot.values()) {
    const first = spotSlots[0]!;

    // Aggregate multiple slots of the same Pokémon at this spot.
    const byMon = new Map<number, EvSpotMon>();
    for (const s of spotSlots) {
      const targetEvs = s.evs[stat];
      const totalEvs =
        s.evs.hp +
        s.evs.attack +
        s.evs.defense +
        s.evs.speed +
        s.evs.spAttack +
        s.evs.spDefense;
      const otherEvs = totalEvs - targetEvs;
      const existing = byMon.get(s.pokemonId);
      if (existing) {
        existing.rate += s.rate;
        existing.minLevel = Math.min(existing.minLevel, s.minLevel);
        existing.maxLevel = Math.max(existing.maxLevel, s.maxLevel);
      } else {
        byMon.set(s.pokemonId, {
          pokemonId: s.pokemonId,
          name: s.pokemonName,
          rate: s.rate,
          evs: { ...s.evs },
          targetEvs,
          otherEvs,
          minLevel: s.minLevel,
          maxLevel: s.maxLevel,
        });
      }
    }

    const mons = [...byMon.values()].sort(
      (a, b) =>
        Number(b.targetEvs > 0 && b.otherEvs === 0) -
          Number(a.targetEvs > 0 && a.otherEvs === 0) ||
        Number(b.targetEvs > 0) - Number(a.targetEvs > 0) ||
        b.rate - a.rate ||
        b.targetEvs - a.targetEvs ||
        a.pokemonId - b.pokemonId,
    );

    let expectedEvs = 0;
    let pureChance = 0;
    let targetChance = 0;
    let minLevel = Infinity;
    let maxLevel = 0;

    for (const m of mons) {
      if (m.targetEvs > 0) {
        expectedEvs += (m.rate / 100) * m.targetEvs;
        targetChance += m.rate;
        if (m.otherEvs === 0) pureChance += m.rate;
        minLevel = Math.min(minLevel, m.minLevel);
        maxLevel = Math.max(maxLevel, m.maxLevel);
      }
    }

    if (expectedEvs <= 0) continue;
    const isPure = pureChance === 100;
    if (pureOnly && !isPure) continue;

    // Signature for collapsing identical rooms in the same mapSection.
    const signature =
      `${first.mapSection}|${first.method}|` +
      mons
        .map((m) => `${m.pokemonId}:${m.rate}:${m.minLevel}-${m.maxLevel}`)
        .join(",");

    built.push({
      locationId: first.locationId,
      name: first.locationName,
      mapSection: first.mapSection,
      roomCount: 1,
      method: first.method,
      expectedEvs: Math.round(expectedEvs * 100) / 100,
      pureChance,
      targetChance,
      isPure,
      minLevel,
      maxLevel,
      mons,
      signature,
    });
  }

  // Collapse identical dungeon rooms within the same mapSection.
  const grouped = new Map<string, BuiltSpot[]>();
  for (const spot of built) {
    const list = grouped.get(spot.signature);
    if (list) list.push(spot);
    else grouped.set(spot.signature, [spot]);
  }

  const collapsed: EvSpot[] = [];
  for (const list of grouped.values()) {
    list.sort((a, b) =>
      a.name.localeCompare(b.name, "en", {
        numeric: true,
        sensitivity: "base",
      }),
    );
    const rep = list[0]!;
    const { signature: _, ...rest } = rep;
    collapsed.push({
      ...rest,
      name:
        list.length > 1 ? sharedRoomPrefix(list.map((s) => s.name)) : rep.name,
      roomCount: list.length,
    });
  }

  return collapsed.sort(
    (a, b) =>
      Number(b.isPure) - Number(a.isPure) ||
      b.expectedEvs - a.expectedEvs ||
      b.pureChance - a.pureChance ||
      a.minLevel - b.minLevel ||
      a.name.localeCompare(b.name, "en", {
        numeric: true,
        sensitivity: "base",
      }),
  );
}
