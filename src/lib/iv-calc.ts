import { STATS, TYPES, type PokemonType, type Stat } from "@/db/schema";
import { hiddenPower } from "@/lib/damage";
import { hpStat, otherStat, uniformSpread, type StatSpread } from "@/lib/stats";

/** The 16 types Hidden Power can be in Gen 3 (never Normal or "???"). */
export const HIDDEN_POWER_TYPES: readonly PokemonType[] = TYPES.filter(
  (t) => t !== "normal" && t !== "???",
);

export type NatureModifier = {
  increasedStat: Stat | null;
  decreasedStat: Stat | null;
};

/** One observed stat snapshot (e.g. a freshly caught Pokémon or a Rare Candy level). */
export type StatSnapshot = {
  level: number;
  /** Observed stats; null/undefined means "not entered yet". */
  stats: Partial<Record<Stat, number | null>>;
  /** Known EVs at this snapshot (defaults to 0 in all stats). */
  evs: StatSpread;
};

/**
 * Emerald's Battle Frontier Stats Judge tells you the Pokémon's highest stat
 * and which bracket its IV falls into.
 */
export type JudgeTier = "decent" | "impressive" | "outstanding" | "flawless";

export const JUDGE_TIERS: {
  tier: JudgeTier;
  label: string;
  range: string;
  min: number;
  max: number;
}[] = [
  { tier: "decent", label: "Rather decent", range: "0–15", min: 0, max: 15 },
  {
    tier: "impressive",
    label: "Quite impressive",
    range: "16–25",
    min: 16,
    max: 25,
  },
  {
    tier: "outstanding",
    label: "Outstanding",
    range: "26–30",
    min: 26,
    max: 30,
  },
  { tier: "flawless", label: "Flawless", range: "31", min: 31, max: 31 },
];

export type JudgeHint = {
  bestStat: Stat | null;
  tier: JudgeTier | null;
};

export type HiddenPowerPossibility = {
  type: PokemonType;
  minPower: number;
  maxPower: number;
};

export type StatIvResult = {
  /** All valid IV values in 0–31 after every constraint. Empty = impossible. */
  possible: number[];
  /** True if the user entered an observed value for this stat in at least one snapshot. */
  entered: boolean;
};

export type IvCalculationResult = {
  byStat: Record<Stat, StatIvResult>;
  /** True if any stat has zero valid IVs under the current inputs/filters. */
  hasConflict: boolean;
  /** Every Hidden Power type & power range reachable from the narrowed IV sets. */
  hiddenPowers: HiddenPowerPossibility[];
};

const ALL_IVS: readonly number[] = Array.from({ length: 32 }, (_, i) => i);

export function natureEffectFor(
  stat: Stat,
  nature: NatureModifier,
): -1 | 0 | 1 {
  if (stat === "hp" || nature.increasedStat === nature.decreasedStat) return 0;
  if (nature.increasedStat === stat) return 1;
  if (nature.decreasedStat === stat) return -1;
  return 0;
}

/**
 * Every IV (0–31) that produces `observed` for `stat` at `level` with `ev`
 * under Gen 3's exact integer stat formula.
 */
export function possibleIvsForStat(
  stat: Stat,
  base: number,
  level: number,
  ev: number,
  natureEffect: -1 | 0 | 1,
  observed: number,
): number[] {
  const clampedLevel = Math.max(1, Math.min(100, Math.floor(level)));
  const clampedEv = Math.max(0, Math.min(255, Math.floor(ev)));
  const out: number[] = [];
  for (let iv = 0; iv <= 31; iv++) {
    const val =
      stat === "hp"
        ? hpStat(base, iv, clampedEv, clampedLevel)
        : otherStat(base, iv, clampedEv, clampedLevel, natureEffect);
    if (val === observed) out.push(iv);
  }
  return out;
}

/**
 * Min and max possible value of `stat` at `level` given `ev` and `nature`
 * (used as input hints so players immediately see valid stat bounds).
 */
export function statBoundsAt(
  stat: Stat,
  base: number,
  level: number,
  ev: number,
  nature: NatureModifier,
): { min: number; max: number } {
  const clampedLevel = Math.max(1, Math.min(100, Math.floor(level)));
  const clampedEv = Math.max(0, Math.min(255, Math.floor(ev)));
  if (stat === "hp") {
    return {
      min: hpStat(base, 0, clampedEv, clampedLevel),
      max: hpStat(base, 31, clampedEv, clampedLevel),
    };
  }
  const eff = natureEffectFor(stat, nature);
  return {
    min: otherStat(base, 0, clampedEv, clampedLevel, eff),
    max: otherStat(base, 31, clampedEv, clampedLevel, eff),
  };
}

/**
 * Enumerates every reachable Hidden Power type and power range from the six
 * per-stat IV sets. Because Hidden Power depends only on `(iv & 3)` per stat,
 * there are at most 4⁶ = 4,096 combinations, so this is exact and instant.
 */
export function possibleHiddenPowers(
  ivSets: Record<Stat, number[]>,
): HiddenPowerPossibility[] {
  const mod4Sets: number[][] = STATS.map((stat) => {
    const seen = new Set<number>();
    for (const iv of ivSets[stat]) seen.add(iv & 3);
    return [...seen];
  });
  if (mod4Sets.some((s) => s.length === 0)) return [];

  const ranges = new Map<PokemonType, { minPower: number; maxPower: number }>();
  const sample = uniformSpread(0);

  const walk = (index: number) => {
    if (index === STATS.length) {
      const { type, power } = hiddenPower(sample);
      const cur = ranges.get(type);
      if (!cur) {
        ranges.set(type, { minPower: power, maxPower: power });
      } else {
        if (power < cur.minPower) cur.minPower = power;
        if (power > cur.maxPower) cur.maxPower = power;
      }
      return;
    }
    const stat = STATS[index]!;
    for (const low2 of mod4Sets[index]!) {
      sample[stat] = low2;
      walk(index + 1);
    }
  };
  walk(0);

  return HIDDEN_POWER_TYPES.filter((t) => ranges.has(t)).map((type) => ({
    type,
    ...ranges.get(type)!,
  }));
}

/**
 * Narrows each stat's IV set using a known Hidden Power type (e.g. discovered
 * by hitting a Kecleon). Checks all ≤ 64 parity combinations and keeps only
 * IVs whose parity can participate in at least one valid combination.
 */
function filterByHiddenPowerType(
  ivSets: Record<Stat, number[]>,
  targetType: PokemonType,
): Record<Stat, number[]> {
  const paritySets: number[][] = STATS.map((stat) => {
    const seen = new Set<number>();
    for (const iv of ivSets[stat]) seen.add(iv & 1);
    return [...seen];
  });
  if (paritySets.some((s) => s.length === 0)) {
    return {
      hp: [],
      attack: [],
      defense: [],
      speed: [],
      spAttack: [],
      spDefense: [],
    };
  }

  const allowedParity = STATS.map(() => new Set<number>());
  const sample = uniformSpread(0);

  const walk = (index: number) => {
    if (index === STATS.length) {
      if (hiddenPower(sample).type === targetType) {
        for (let i = 0; i < STATS.length; i++) {
          allowedParity[i]!.add(sample[STATS[i]!] & 1);
        }
      }
      return;
    }
    const stat = STATS[index]!;
    for (const bit of paritySets[index]!) {
      sample[stat] = bit;
      walk(index + 1);
    }
  };
  walk(0);

  const narrowed = {} as Record<Stat, number[]>;
  STATS.forEach((stat, i) => {
    const allowed = allowedParity[i]!;
    narrowed[stat] = ivSets[stat].filter((iv) => allowed.has(iv & 1));
  });
  return narrowed;
}

/**
 * Intersects valid IVs across one or more level snapshots, optional Emerald
 * Stats Judge feedback, and an optional known Hidden Power type.
 */
export function calculateIvRanges({
  base,
  nature,
  snapshots,
  hiddenPowerType = null,
  judge = null,
}: {
  base: StatSpread;
  nature: NatureModifier;
  snapshots: StatSnapshot[];
  hiddenPowerType?: PokemonType | null;
  judge?: JudgeHint | null;
}): IvCalculationResult {
  const ivSets = {} as Record<Stat, number[]>;
  const entered = {} as Record<Stat, boolean>;

  for (const stat of STATS) {
    let current: number[] = [...ALL_IVS];
    let hasValue = false;
    const eff = natureEffectFor(stat, nature);

    for (const snap of snapshots) {
      const obs = snap.stats[stat];
      if (obs === null || obs === undefined || Number.isNaN(obs)) continue;
      hasValue = true;
      const allowed = new Set(
        possibleIvsForStat(
          stat,
          base[stat],
          snap.level,
          snap.evs[stat] ?? 0,
          eff,
          obs,
        ),
      );
      current = current.filter((iv) => allowed.has(iv));
    }

    ivSets[stat] = current;
    entered[stat] = hasValue;
  }

  // Optional Emerald Stats Judge constraint: best stat & its IV bracket.
  if (judge?.bestStat || judge?.tier) {
    const tierInfo = judge.tier
      ? JUDGE_TIERS.find((t) => t.tier === judge.tier)
      : null;

    if (judge.bestStat && tierInfo) {
      ivSets[judge.bestStat] = ivSets[judge.bestStat].filter(
        (iv) => iv >= tierInfo.min && iv <= tierInfo.max,
      );
    }

    // No stat can exceed the highest possible IV of the named best stat (or tier max).
    const cap = judge.bestStat
      ? (ivSets[judge.bestStat].at(-1) ?? -1)
      : (tierInfo?.max ?? 31);
    if (cap >= 0) {
      for (const stat of STATS) {
        ivSets[stat] = ivSets[stat].filter((iv) => iv <= cap);
      }
    }

    // If a best stat is named, it must be at least as high as the minimum of every other stat.
    if (judge.bestStat) {
      const floor = Math.max(0, ...STATS.map((s) => ivSets[s][0] ?? 0));
      ivSets[judge.bestStat] = ivSets[judge.bestStat].filter(
        (iv) => iv >= floor,
      );
    }
  }

  const finalSets = hiddenPowerType
    ? filterByHiddenPowerType(ivSets, hiddenPowerType)
    : ivSets;

  const byStat = {} as Record<Stat, StatIvResult>;
  let hasConflict = false;
  for (const stat of STATS) {
    const possible = finalSets[stat];
    if (possible.length === 0) hasConflict = true;
    byStat[stat] = { possible, entered: entered[stat] };
  }

  const hiddenPowers = hasConflict
    ? []
    : possibleHiddenPowers(finalSets).filter(
        (hp) => !hiddenPowerType || hp.type === hiddenPowerType,
      );
  return { byStat, hasConflict, hiddenPowers };
}

/**
 * Formats an IV candidate set compactly:
 * - [] → "Invalid"
 * - [31] → "31"
 * - [28, 29, 30, 31] → "28–31"
 * - [28, 30] → "28, 30"
 * - [15, 17, 19, 21] → "15–21 (odd)"
 */
export function formatIvSet(ivs: number[]): string {
  if (ivs.length === 0) return "Invalid";
  if (ivs.length === 1) return String(ivs[0]);
  if (ivs.length <= 3) {
    // Contiguous short range like [29, 30, 31] → "29–31"
    const isContiguous = ivs.every((v, i) => i === 0 || v === ivs[i - 1]! + 1);
    if (isContiguous) return `${ivs[0]}–${ivs[ivs.length - 1]}`;
    return ivs.join(", ");
  }
  const isContiguous = ivs.every((v, i) => i === 0 || v === ivs[i - 1]! + 1);
  if (isContiguous) return `${ivs[0]}–${ivs[ivs.length - 1]}`;
  const allOdd = ivs.every((v) => (v & 1) === 1);
  const allEven = ivs.every((v) => (v & 1) === 0);
  if (allOdd) return `${ivs[0]}–${ivs[ivs.length - 1]} (odd)`;
  if (allEven) return `${ivs[0]}–${ivs[ivs.length - 1]} (even)`;
  return `${ivs[0]}–${ivs[ivs.length - 1]}`;
}

/**
 * Resolves an IV calculation result into a concrete 6-stat spread suitable for
 * saving to a team member. Exact stats use their single IV; narrowed ranges use
 * their midpoint; untouched 0–31 stats keep `fallback[stat]` (or 31).
 */
export function resolveCalculatedIvs(
  result: IvCalculationResult,
  fallback?: StatSpread,
): {
  ivs: StatSpread;
  updatedStats: Stat[];
  exactStats: Stat[];
  approximatedStats: Stat[];
} {
  const ivs = {} as StatSpread;
  const updatedStats: Stat[] = [];
  const exactStats: Stat[] = [];
  const approximatedStats: Stat[] = [];

  for (const stat of STATS) {
    const entry = result.byStat[stat];
    const narrowed = entry.entered || entry.possible.length < 32;
    if (entry.possible.length === 1) {
      ivs[stat] = entry.possible[0]!;
      updatedStats.push(stat);
      exactStats.push(stat);
    } else if (narrowed && entry.possible.length > 0) {
      ivs[stat] = entry.possible[Math.floor(entry.possible.length / 2)]!;
      updatedStats.push(stat);
      approximatedStats.push(stat);
    } else {
      ivs[stat] = fallback ? fallback[stat] : 31;
    }
  }

  return { ivs, updatedStats, exactStats, approximatedStats };
}

/**
 * Detects stats that are confirmed 31 IV (`possible` is `[31]`) or narrowed
 * and still able to be 31 IV, for saving straight to the 31-IV Breeder Box.
 */
export function detectPerfectIvs(result: IvCalculationResult): {
  confirmed: Stat[];
  possible: Stat[];
} {
  const confirmed: Stat[] = [];
  const possible: Stat[] = [];
  for (const stat of STATS) {
    const entry = result.byStat[stat];
    if (entry.possible.length === 1 && entry.possible[0] === 31) {
      confirmed.push(stat);
    } else if (
      (entry.entered || entry.possible.length < 32) &&
      entry.possible.length > 1 &&
      entry.possible.includes(31)
    ) {
      possible.push(stat);
    }
  }
  return { confirmed, possible };
}

/**
 * Maps a species' raw Gen 3 `genderRatio` (0 = always male, 254 = always
 * female, 255 = genderless, otherwise dual-gender) to a default breeder gender.
 */
export function defaultBreederGender(
  genderRatio: number,
): "male" | "female" | "genderless" {
  if (genderRatio === 255) return "genderless";
  if (genderRatio === 254) return "female";
  return "male";
}

/** Whether a species has a fixed single gender (or is genderless) in Gen 3. */
export function isFixedGenderRatio(genderRatio: number): boolean {
  return genderRatio === 0 || genderRatio === 254 || genderRatio === 255;
}
