import { TYPES, type PokemonType } from "@/db/schema";
import type { TypeMatchup } from "@/lib/damage";

/** The 17 real Gen 3 types (excluding Curse's "???"). */
export const REAL_TYPES: readonly PokemonType[] = TYPES.filter(
  (t) => t !== "???",
);

export type DefensiveAbilityNote = {
  abilityKey: string;
  label: string;
  /** True when the species always has this ability (its only ability). */
  guaranteed: boolean;
};

export type DefensiveProfile = {
  /** Multiplier for each of the 17 attacking types (0, 0.25, 0.5, 1, 2, 4). */
  multipliers: Record<PokemonType, number>;
  /** Grouped non-neutral buckets for display. */
  quadWeak: PokemonType[];
  weak: PokemonType[];
  resist: PokemonType[];
  quadResist: PokemonType[];
  immune: PokemonType[];
  /** Gen 3 defensive ability notes (e.g. Levitate, Thick Fat, Flash Fire). */
  abilityNotes: DefensiveAbilityNote[];
};

const ABILITY_DEFENSE: Record<
  string,
  {
    label: string;
    apply: (attacking: PokemonType, current: number) => number;
  }
> = {
  ABILITY_LEVITATE: {
    label: "Levitate: immune to Ground",
    apply: (t, m) => (t === "ground" ? 0 : m),
  },
  ABILITY_FLASH_FIRE: {
    label: "Flash Fire: immune to Fire",
    apply: (t, m) => (t === "fire" ? 0 : m),
  },
  ABILITY_WATER_ABSORB: {
    label: "Water Absorb: immune to Water",
    apply: (t, m) => (t === "water" ? 0 : m),
  },
  ABILITY_VOLT_ABSORB: {
    label: "Volt Absorb: immune to Electric",
    apply: (t, m) => (t === "electric" ? 0 : m),
  },
  ABILITY_THICK_FAT: {
    label: "Thick Fat: halves Fire & Ice",
    apply: (t, m) => (t === "fire" || t === "ice" ? m * 0.5 : m),
  },
  ABILITY_WONDER_GUARD: {
    label: "Wonder Guard: only super-effective moves hit",
    apply: (_t, m) => (m > 1 ? m : 0),
  },
};

function chartLookup(chart: readonly TypeMatchup[]) {
  const map = new Map<string, number>();
  for (const row of chart) {
    map.set(`${row.attackingType}:${row.defendingType}`, row.multiplier);
  }
  return (atk: PokemonType, def: PokemonType) => map.get(`${atk}:${def}`) ?? 1;
}

/** Effectiveness of `attacking` against `(type1, type2)` in Gen 3. */
export function typeEffectiveness(
  attacking: PokemonType,
  type1: PokemonType,
  type2: PokemonType | null,
  chart: readonly TypeMatchup[],
): number {
  const lookup = chartLookup(chart);
  const m1 = lookup(attacking, type1);
  const m2 = type2 && type2 !== type1 ? lookup(attacking, type2) : 1;
  return m1 * m2;
}

export type OffensiveProfile = {
  /** Multiplier against each of the 17 defending types (0, 0.5, 1, 2). */
  multipliers: Record<PokemonType, number>;
  superEffective: PokemonType[];
  notVeryEffective: PokemonType[];
  noEffect: PokemonType[];
};

/** Computes an attacking type's Gen 3 offensive matchups across all 17 types. */
export function offensiveProfile(
  attacking: PokemonType,
  chart: readonly TypeMatchup[],
): OffensiveProfile {
  const lookup = chartLookup(chart);
  const multipliers = {} as Record<PokemonType, number>;
  const superEffective: PokemonType[] = [];
  const notVeryEffective: PokemonType[] = [];
  const noEffect: PokemonType[] = [];

  for (const def of REAL_TYPES) {
    const m = lookup(attacking, def);
    multipliers[def] = m;
    if (m === 0) noEffect.push(def);
    else if (m > 1) superEffective.push(def);
    else if (m < 1) notVeryEffective.push(def);
  }

  return { multipliers, superEffective, notVeryEffective, noEffect };
}

/**
 * Computes a Pokémon's defensive type profile from the Gen 3 type chart.
 * If the species has only one ability and it alters type defense (e.g.
 * Flygon's Levitate, Shedinja's Wonder Guard, Vaporeon's Water Absorb), it is
 * folded directly into the multipliers; optional second abilities are listed
 * as notes so both possibilities are clear.
 */
export function defensiveProfile(
  type1: PokemonType,
  type2: PokemonType | null,
  chart: readonly TypeMatchup[],
  abilityKeys: readonly string[] = [],
): DefensiveProfile {
  const lookup = chartLookup(chart);
  const uniqueAbilities = [...new Set(abilityKeys)];
  const abilityNotes: DefensiveAbilityNote[] = [];
  const guaranteedModifiers: ((t: PokemonType, m: number) => number)[] = [];

  for (const key of uniqueAbilities) {
    const def = ABILITY_DEFENSE[key];
    if (!def) continue;
    const guaranteed = uniqueAbilities.length === 1;
    abilityNotes.push({ abilityKey: key, label: def.label, guaranteed });
    if (guaranteed) guaranteedModifiers.push(def.apply);
  }

  const multipliers = {} as Record<PokemonType, number>;
  const quadWeak: PokemonType[] = [];
  const weak: PokemonType[] = [];
  const resist: PokemonType[] = [];
  const quadResist: PokemonType[] = [];
  const immune: PokemonType[] = [];

  for (const atk of REAL_TYPES) {
    let m =
      lookup(atk, type1) * (type2 && type2 !== type1 ? lookup(atk, type2) : 1);
    for (const apply of guaranteedModifiers) m = apply(atk, m);
    multipliers[atk] = m;
    if (m === 0) immune.push(atk);
    else if (m >= 4) quadWeak.push(atk);
    else if (m > 1) weak.push(atk);
    else if (m <= 0.25) quadResist.push(atk);
    else if (m < 1) resist.push(atk);
  }

  return {
    multipliers,
    quadWeak,
    weak,
    resist,
    quadResist,
    immune,
    abilityNotes,
  };
}

export type TeamCoverageInput = {
  type1: PokemonType;
  type2: PokemonType | null;
  abilityKey?: string | null;
  /** Types of damaging moves on this member (power > 0). */
  attackingMoveTypes: PokemonType[];
};

export type TeamTypeRow = {
  type: PokemonType;
  /** Team members weak (2× or 4×) to this type. */
  weak: number;
  /** Team members doubly weak (4×) to this type. */
  quadWeak: number;
  /** Team members resistant (0.5×, 0.25×) or immune (0×) to this type. */
  resist: number;
  /** Team members immune (0×) to this type. */
  immune: number;
  /** Damaging moves on the team that hit this type super-effectively. */
  superEffectiveMoves: number;
  /** Distinct team members with at least one move super-effective against this type. */
  superEffectiveMembers: number;
  /** Exact defensive multiplier (0, 0.25, 0.5, 1, 2, 4) per member in order. */
  perMemberDefense: number[];
  /** Whether each member has at least one damaging move super-effective against this type. */
  perMemberOffense: boolean[];
};

export type TeamCoverageSummary = {
  rows: TeamTypeRow[];
  /** Types where ≥2 members are weak and 0 resist/immune. */
  unresistedWeaknesses: PokemonType[];
  /** Types no damaging move on the team hits super-effectively. */
  uncoveredDefenseTypes: PokemonType[];
  hasDamagingMoves: boolean;
};

/** Compact label for a Gen 3 defensive multiplier. */
export function formatDefenseMultiplier(m: number): string {
  if (m === 0) return "0×";
  if (m <= 0.25) return "¼×";
  if (m < 1) return "½×";
  if (m >= 4) return "4×";
  if (m > 1) return "2×";
  return "1×";
}

/** Computes defensive weaknesses/resistances and offensive move coverage for a team. */
export function analyzeTeamCoverage(
  members: readonly TeamCoverageInput[],
  chart: readonly TypeMatchup[],
): TeamCoverageSummary {
  const lookup = chartLookup(chart);
  const profiles = members.map((m) =>
    defensiveProfile(
      m.type1,
      m.type2,
      chart,
      m.abilityKey ? [m.abilityKey] : [],
    ),
  );
  const allMoves = members.flatMap((m) => m.attackingMoveTypes);
  const hasDamagingMoves = allMoves.length > 0;

  const rows: TeamTypeRow[] = REAL_TYPES.map((type) => {
    let weak = 0;
    let quadWeak = 0;
    let resist = 0;
    let immune = 0;
    const perMemberDefense: number[] = [];

    for (const p of profiles) {
      const m = p.multipliers[type];
      perMemberDefense.push(m);
      if (m >= 4) {
        weak += 1;
        quadWeak += 1;
      } else if (m > 1) {
        weak += 1;
      } else if (m === 0) {
        resist += 1;
        immune += 1;
      } else if (m < 1) {
        resist += 1;
      }
    }

    let superEffectiveMoves = 0;
    let superEffectiveMembers = 0;
    const perMemberOffense: boolean[] = [];

    for (const member of members) {
      let memberHits = false;
      for (const moveType of member.attackingMoveTypes) {
        if (lookup(moveType, type) > 1) {
          superEffectiveMoves += 1;
          memberHits = true;
        }
      }
      if (memberHits) superEffectiveMembers += 1;
      perMemberOffense.push(memberHits);
    }

    return {
      type,
      weak,
      quadWeak,
      resist,
      immune,
      superEffectiveMoves,
      superEffectiveMembers,
      perMemberDefense,
      perMemberOffense,
    };
  });

  const unresistedWeaknesses = rows
    .filter((r) => r.weak >= 2 && r.resist === 0)
    .map((r) => r.type);

  const uncoveredDefenseTypes = hasDamagingMoves
    ? rows.filter((r) => r.superEffectiveMoves === 0).map((r) => r.type)
    : [];

  return {
    rows,
    unresistedWeaknesses,
    uncoveredDefenseTypes,
    hasDamagingMoves,
  };
}
