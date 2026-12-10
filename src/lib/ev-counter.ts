/**
 * Pure Gen 3 live EV training counter logic, matching pret/pokeemerald
 * (`src/pokemon.c`: `GainEffort` and `PokemonUseItemEffects`).
 *
 * Gen 3 rules:
 * - Max per stat: 255 (`MAX_PER_STAT_EVS`, only multiples of 4 add stats).
 * - Max total across all 6 stats: 510 (`MAX_TOTAL_EVS`).
 * - Vitamins (HP Up, Protein, Iron, Calcium, Zinc, Carbos): +10 up to 100
 *   per stat (`EV_ITEM_RAISE_LIMIT`), also bounded by the 510 total cap.
 * - Emerald EV-reducing berries (Pomeg, Kelpsy, Qualot, Hondew, Grepa,
 *   Tamato): subtract 10 straight from the stat down to 0 (the Gen 4
 *   "drop >100 to 100" cap did not exist in Gen 3).
 */
import { STATS, type Stat } from "@/db/schema";
import type { EvBonus } from "@/lib/ev-spots";
import { uniformSpread, type StatSpread } from "@/lib/stats";
import { evTotal, MAX_EV, MAX_EV_TOTAL, withEv } from "@/lib/teams";

export const EV_VITAMIN_LIMIT = 100;
export const EV_VITAMIN_GAIN = 10;
export const EV_BERRY_DROP = 10;
export const EV_TARGET_PRESETS = [0, 4, 128, 252] as const;

export const EV_VITAMIN_NAME: Record<Stat, string> = {
  hp: "HP Up",
  attack: "Protein",
  defense: "Iron",
  spAttack: "Calcium",
  spDefense: "Zinc",
  speed: "Carbos",
};

/** Emerald EV-reducing berries (−10 EVs in Gen 3, clamped at 0). */
export const EV_BERRY_NAME: Record<Stat, string> = {
  hp: "Pomeg",
  attack: "Kelpsy",
  defense: "Qualot",
  spAttack: "Hondew",
  spDefense: "Grepa",
  speed: "Tamato",
};

/** Secondary EV counter for a party Pokémon holding Exp. Share (1× base, or 2× with Pokérus). */
export type ExpShareCounter = {
  enabled: boolean;
  evs: StatSpread;
  targets: StatSpread;
  pokerus: boolean;
};

export type PersistedEvCounter = {
  evs: StatSpread;
  targets: StatSpread;
  bonus: EvBonus;
  expShare?: ExpShareCounter;
};

export function defaultExpShareCounter(): ExpShareCounter {
  return {
    enabled: false,
    evs: uniformSpread(0),
    targets: {
      hp: 0,
      attack: 252,
      defense: 0,
      spAttack: 0,
      spDefense: 0,
      speed: 252,
    },
    pokerus: false,
  };
}

export function defaultEvCounter(): PersistedEvCounter {
  return {
    evs: uniformSpread(0),
    targets: {
      hp: 0,
      attack: 252,
      defense: 0,
      spAttack: 0,
      spDefense: 0,
      speed: 252,
    },
    bonus: 1,
  };
}

/**
 * Applies EV yields from a KO (multiplied by Macho Brace / Pokérus `bonus`),
 * enforcing both the 255 per-stat cap and the 510 total cap in Gen 3 stat order.
 */
export function applyEvGain(
  current: StatSpread,
  yields: Partial<StatSpread>,
  bonus: EvBonus,
): { next: StatSpread; added: Partial<StatSpread>; totalAdded: number } {
  const next: StatSpread = { ...current };
  const added: Partial<StatSpread> = {};
  let total = evTotal(current);
  let totalAdded = 0;

  for (const stat of STATS) {
    const rawYield = yields[stat] ?? 0;
    if (rawYield <= 0) continue;
    const roomTotal = Math.max(0, MAX_EV_TOTAL - total);
    if (roomTotal === 0) break;
    const roomStat = Math.max(0, MAX_EV - next[stat]);
    const gain = Math.min(rawYield * bonus, roomStat, roomTotal);
    if (gain <= 0) continue;
    next[stat] += gain;
    total += gain;
    totalAdded += gain;
    added[stat] = gain;
  }

  return { next, added, totalAdded };
}

/** Whether a Gen 3 vitamin can currently raise `stat` (below 100 and total < 510). */
export function canUseVitamin(current: StatSpread, stat: Stat): boolean {
  return current[stat] < EV_VITAMIN_LIMIT && evTotal(current) < MAX_EV_TOTAL;
}

/**
 * Applies one Gen 3 vitamin (+10 EVs, capped at 100 in the stat and 510 total),
 * matching `pokeemerald/src/pokemon.c` lines 4990–5008.
 */
export function applyVitamin(
  current: StatSpread,
  stat: Stat,
): { next: StatSpread; added: number } {
  if (!canUseVitamin(current, stat)) return { next: current, added: 0 };
  const roomStat = EV_VITAMIN_LIMIT - current[stat];
  const roomTotal = MAX_EV_TOTAL - evTotal(current);
  const added = Math.min(EV_VITAMIN_GAIN, roomStat, roomTotal);
  if (added <= 0) return { next: current, added: 0 };
  return {
    next: { ...current, [stat]: current[stat] + added },
    added,
  };
}

/** Whether an Emerald EV-reducing berry can reduce `stat` (current > 0). */
export function canUseEvBerry(current: StatSpread, stat: Stat): boolean {
  return current[stat] > 0;
}

/**
 * Applies one Emerald EV-reducing berry (−10 EVs, floored at 0),
 * matching `pokeemerald/src/pokemon.c` lines 5009–5021.
 */
export function applyEvBerry(
  current: StatSpread,
  stat: Stat,
): { next: StatSpread; removed: number } {
  if (!canUseEvBerry(current, stat)) return { next: current, removed: 0 };
  const removed = Math.min(EV_BERRY_DROP, current[stat]);
  return {
    next: { ...current, [stat]: current[stat] - removed },
    removed,
  };
}

/** Updates a single stat's EV target (0–255). */
export function setEvTarget(
  targets: StatSpread,
  stat: Stat,
  value: number,
): StatSpread {
  const clamped = Math.max(0, Math.min(MAX_EV, Math.floor(value) || 0));
  return { ...targets, [stat]: clamped };
}

/**
 * How many EVs are still needed in `stat` to reach `targets[stat]`,
 * capped by the remaining 510 total EV budget.
 */
export function remainingToTarget(
  evs: StatSpread,
  targets: StatSpread,
  stat: Stat,
): number {
  const need = Math.max(0, targets[stat] - evs[stat]);
  const budget = Math.max(0, MAX_EV_TOTAL - evTotal(evs));
  return Math.min(need, budget);
}

/** KOs still needed to finish `remainingEvs` at `yieldPerKo * bonus` per KO. */
export function kosRemaining(
  remainingEvs: number,
  yieldPerKo: number,
  bonus: EvBonus,
): number {
  if (remainingEvs <= 0 || yieldPerKo <= 0) return 0;
  return Math.ceil(remainingEvs / (yieldPerKo * bonus));
}

/** Formats a brief action summary like "+4 Spd" or "+2 Atk, +2 Spd". */
export function formatEvGainSummary(
  added: Partial<StatSpread>,
  shortNames: Record<Stat, string>,
): string {
  const parts: string[] = [];
  for (const stat of STATS) {
    const n = added[stat];
    if (n && n > 0) parts.push(`+${n} ${shortNames[stat]}`);
  }
  return parts.join(", ");
}

function parseSpread(raw: unknown, enforceTotal: boolean): StatSpread {
  let out = uniformSpread(0);
  if (!raw || typeof raw !== "object") return out;
  const rec = raw as Record<string, unknown>;
  for (const stat of STATS) {
    const n = Number(rec[stat]);
    if (!Number.isFinite(n) || n <= 0) continue;
    out = enforceTotal
      ? withEv(out, stat, n)
      : { ...out, [stat]: Math.min(MAX_EV, Math.floor(n)) };
  }
  return out;
}

export function parseEvCounterState(raw: string | null): PersistedEvCounter {
  const fallback = defaultEvCounter();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const bonus =
      parsed.bonus === 1 || parsed.bonus === 2 || parsed.bonus === 4
        ? parsed.bonus
        : 1;
    const rawShare =
      parsed.expShare && typeof parsed.expShare === "object"
        ? (parsed.expShare as Record<string, unknown>)
        : null;
    const shareFallback = defaultExpShareCounter();
    const expShare: ExpShareCounter | undefined = rawShare
      ? {
          enabled: rawShare.enabled === true,
          evs: parseSpread(rawShare.evs, true),
          targets: rawShare.targets
            ? parseSpread(rawShare.targets, false)
            : shareFallback.targets,
          pokerus: rawShare.pokerus === true,
        }
      : undefined;
    return {
      evs: parseSpread(parsed.evs, true),
      targets: parsed.targets
        ? parseSpread(parsed.targets, false)
        : fallback.targets,
      bonus,
      ...(expShare ? { expShare } : {}),
    };
  } catch {
    return fallback;
  }
}

export function serializeEvCounterState(state: PersistedEvCounter): string {
  return JSON.stringify(state);
}
