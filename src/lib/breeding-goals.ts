import { GAMES, STATS, type Game, type Stat } from "@/db/schema";

export type BreedingGoal = {
  id: string;
  pokemonId: number;
  game: Game;
  natureId: number | null;
  eggMoveIds: number[];
  /** Target stats desired to be 31 IV (e.g. 3 stats for a Frontier mon). */
  targetIvs: Stat[];
  /** Stats currently 31 IV on Mother (or Ditto). */
  motherIvs: Stat[];
  /** Stats currently 31 IV on Father (or non-Ditto parent). */
  fatherIvs: Stat[];
  /** In Emerald, Everstone on Mother/Ditto passes nature 50% of the time. */
  everstone: boolean;
  eggMovesDone: boolean;
  natureDone: boolean;
  eggsHatched: number;
  createdAt: number;
};

export type BreederGender = "male" | "female" | "genderless";

/** A Pokémon the player owns with one or more 31 IVs, reusable across breeding goals. */
export type SavedBreeder = {
  id: string;
  pokemonId: number;
  gender: BreederGender;
  /** Stats that are 31 IV on this Pokémon. */
  perfectIvs: Stat[];
  natureId: number | null;
  note: string;
  createdAt: number;
};

export type Gen3IvOdds = {
  /** Exact probability [0..1] of rolling 31 in every stat of `targetIvs`. */
  ivProbability: number;
  /** Exact probability [0..1] of rolling the target nature (1 if no target nature or already done). */
  natureProbability: number;
  /** Combined probability per egg (`ivProbability * natureProbability`). */
  combinedProbability: number;
  /** Expected average eggs needed (`1 / combinedProbability`). */
  expectedEggs: number;
};

export type IvProgressMilestone = {
  /** Number of target 31 IVs this stepping-stone parent achieves (e.g. 2 out of 3). */
  count: number;
  /** The specific target stats to combine in this step. */
  stats: Stat[];
  /** Exact odds per egg for hatching this intermediate parent (IVs only). */
  odds: Gen3IvOdds;
};

export type IvBreedingProgress = {
  /** Total target 31 IVs requested (e.g. 3). */
  targetCount: number;
  /** How many of `targetIvs` are 31 on Mother/Ditto. */
  motherHits: number;
  /** How many of `targetIvs` are 31 on Father. */
  fatherHits: number;
  /** Highest number of target 31 IVs on a single parent right now (0..targetCount). */
  bestParentHits: number;
  /** Unique target 31 IVs covered across Mother + Father (0..targetCount). */
  pairCovered: number;
  /** Target 31 IVs present on BOTH parents (safest for inheritance). */
  sharedHits: number;
  /** Target stats not yet on either parent. */
  missingStats: Stat[];
  /** Current IV ladder milestone reached by your best parent (0..targetCount). */
  stage: number;
  /** Short headline describing the current breeding stage. */
  stageLabel: string;
  /** Actionable 1-line guidance for the next step. */
  nextStepLabel: string;
  /**
   * When your pair covers more target IVs than your best single parent AND you
   * haven't reached the final target count yet (e.g., 1×31 + 1×31 → 2×31 on the
   * way to 3×31), gives exact odds for hatching that next intermediate parent.
   */
  nextMilestone: IvProgressMilestone | null;
};

const VALID_GAMES = new Set<string>(GAMES);
const VALID_STATS = new Set<string>(STATS);
const VALID_GENDERS = new Set<string>(["male", "female", "genderless"]);
const RANDOM_31 = 1 / 32;
const NATURE_COUNT = 25;

// Exact stat pools in Pokémon Emerald's InheritIVs() (pokeemerald/src/daycare.c):
// Pick 1: all 6 stats; Pick 2: 5 non-HP stats; Pick 3: 4 stats excluding HP & Defense.
// Later picks can overwrite earlier ones.
const EMERALD_POOL_1: readonly number[] = [0, 1, 2, 3, 4, 5];
const EMERALD_POOL_2: readonly number[] = [1, 2, 3, 4, 5];
const EMERALD_POOL_3: readonly number[] = [1, 3, 4, 5];

/** Precomputed 20 distinct 3-stat combinations out of 6 stats (for R/S/FR/LG). */
const DISTINCT_TRIPLES: readonly [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (let a = 0; a < 6; a++) {
    for (let b = a + 1; b < 6; b++) {
      for (let c = b + 1; c < 6; c++) {
        out.push([a, b, c]);
      }
    }
  }
  return out;
})();

/**
 * Computes the EXACT probability per egg of hatching 31 IVs in every stat in
 * `targetIvs` (plus optional target Nature), accurately modeling:
 * - Emerald's shrinking-pool IV inheritance with overwrites (960 exact outcomes)
 * - Ruby/Sapphire/FireRed/LeafGreen's 3 distinct stats without overwrite (160 exact outcomes)
 * - Emerald's Everstone 50% nature pass (+ 1/25 natural fallback = 13/25 = 52%)
 */
export function calculateGen3IvOdds(params: {
  game: Game;
  targetIvs: readonly Stat[];
  motherIvs: readonly Stat[];
  fatherIvs: readonly Stat[];
  hasTargetNature: boolean;
  everstone: boolean;
}): Gen3IvOdds {
  const { game, targetIvs, motherIvs, fatherIvs, hasTargetNature, everstone } =
    params;

  const targetIndices = targetIvs
    .map((s) => STATS.indexOf(s))
    .filter((idx) => idx >= 0);
  const motherMask = new Set(motherIvs.map((s) => STATS.indexOf(s)));
  const fatherMask = new Set(fatherIvs.map((s) => STATS.indexOf(s)));

  const evalSources = (sources: (0 | 1 | 2)[]) => {
    // 0 = random (1/32), 1 = Mother, 2 = Father
    let prob = 1;
    for (const idx of targetIndices) {
      const src = sources[idx]!;
      if (src === 0) prob *= RANDOM_31;
      else if (src === 1) {
        if (!motherMask.has(idx)) return 0;
      } else {
        if (!fatherMask.has(idx)) return 0;
      }
    }
    return prob;
  };

  let ivProbability = 1;
  if (targetIndices.length > 0) {
    let totalProb = 0;
    let totalOutcomes = 0;

    if (game === "emerald") {
      // Exact enumeration of all 6*2 * 5*2 * 4*2 = 960 outcomes.
      const sources: (0 | 1 | 2)[] = [0, 0, 0, 0, 0, 0];
      for (const s1 of EMERALD_POOL_1) {
        for (const p1 of [1, 2] as const) {
          for (const s2 of EMERALD_POOL_2) {
            for (const p2 of [1, 2] as const) {
              for (const s3 of EMERALD_POOL_3) {
                for (const p3 of [1, 2] as const) {
                  sources.fill(0);
                  sources[s1] = p1;
                  sources[s2] = p2;
                  sources[s3] = p3;
                  totalProb += evalSources(sources);
                  totalOutcomes += 1;
                }
              }
            }
          }
        }
      }
    } else {
      // Exact enumeration of all C(6,3) * 2^3 = 160 outcomes.
      const sources: (0 | 1 | 2)[] = [0, 0, 0, 0, 0, 0];
      for (const [a, b, c] of DISTINCT_TRIPLES) {
        for (let bits = 0; bits < 8; bits++) {
          sources.fill(0);
          sources[a] = bits & 1 ? 1 : 2;
          sources[b] = bits & 2 ? 1 : 2;
          sources[c] = bits & 4 ? 1 : 2;
          totalProb += evalSources(sources);
          totalOutcomes += 1;
        }
      }
    }

    ivProbability = totalProb / totalOutcomes;
  }

  let natureProbability = 1;
  if (hasTargetNature) {
    if (game === "emerald" && everstone) {
      // 50% Everstone pass + 50% * (1/25) natural chance = 13/25 (52%).
      natureProbability = 0.5 + 0.5 / NATURE_COUNT;
    } else {
      natureProbability = 1 / NATURE_COUNT;
    }
  }

  const combinedProbability = ivProbability * natureProbability;
  const expectedEggs =
    combinedProbability > 0
      ? 1 / combinedProbability
      : Number.POSITIVE_INFINITY;

  return {
    ivProbability,
    natureProbability,
    combinedProbability,
    expectedEggs,
  };
}

/**
 * Analyzes where the current parent pair sits on the Gen 3 IV breeding ladder
 * (0 → 1×31 → 2×31 → 3×31…) and computes exact odds for the next intermediate
 * stepping-stone parent when applicable.
 */
export function analyzeIvProgress(params: {
  game: Game;
  targetIvs: readonly Stat[];
  motherIvs: readonly Stat[];
  fatherIvs: readonly Stat[];
}): IvBreedingProgress {
  const { game, targetIvs, motherIvs, fatherIvs } = params;
  const targetCount = targetIvs.length;

  const motherSet = new Set(motherIvs);
  const fatherSet = new Set(fatherIvs);

  const motherHits = targetIvs.filter((s) => motherSet.has(s)).length;
  const fatherHits = targetIvs.filter((s) => fatherSet.has(s)).length;
  const bestParentHits = Math.max(motherHits, fatherHits);

  const coveredStats = targetIvs.filter(
    (s) => motherSet.has(s) || fatherSet.has(s),
  );
  const pairCovered = coveredStats.length;
  const sharedHits = targetIvs.filter(
    (s) => motherSet.has(s) && fatherSet.has(s),
  ).length;
  const missingStats = targetIvs.filter(
    (s) => !motherSet.has(s) && !fatherSet.has(s),
  );

  // Determine the next intermediate stepping stone when combining parents on
  // the way to a multi-IV goal (e.g. 1×31 + 1×31 → 2×31 toward 3×31).
  let nextMilestone: IvProgressMilestone | null = null;
  const nextCount = bestParentHits + 1;
  if (
    targetCount >= 2 &&
    bestParentHits >= 1 &&
    nextCount < targetCount &&
    pairCovered >= nextCount
  ) {
    // Pick the `nextCount` covered stats that give the best odds for the stepping stone
    // (preferring stats already on the stronger parent + 1 new stat from the partner).
    const stronger = motherHits >= fatherHits ? motherSet : fatherSet;
    const primaryStats = targetIvs.filter((s) => stronger.has(s));
    const partnerOnlyStats = coveredStats.filter((s) => !stronger.has(s));
    const milestoneStats = [
      ...primaryStats,
      ...partnerOnlyStats.slice(0, nextCount - primaryStats.length),
    ];

    nextMilestone = {
      count: milestoneStats.length,
      stats: milestoneStats,
      odds: calculateGen3IvOdds({
        game,
        targetIvs: milestoneStats,
        motherIvs,
        fatherIvs,
        hasTargetNature: false,
        everstone: false,
      }),
    };
  }

  let stageLabel = "";
  let nextStepLabel = "";

  if (targetCount === 0) {
    stageLabel = "No IV targets";
    nextStepLabel = "Edit this goal to add target 31 IVs.";
  } else if (bestParentHits === 0) {
    stageLabel = `0 / ${targetCount} — Need starter parents`;
    nextStepLabel =
      "Catch or load a 1×31 parent from your Breeders Box to begin climbing.";
  } else if (bestParentHits >= targetCount) {
    stageLabel = `${targetCount} / ${targetCount} — Target IV parent reached!`;
    nextStepLabel =
      sharedHits < targetCount
        ? "Pair with a 2–3×31 partner if you're still rolling for Nature or Egg Moves."
        : "Top parent coverage — best possible Gen 3 IV odds!";
  } else if (nextMilestone) {
    stageLabel = `${bestParentHits} / ${targetCount} — Breed a ${nextMilestone.count}×31 parent`;
    nextStepLabel = `Combine your parents to hatch a ${nextMilestone.count}×31, then swap it in to cut final odds.`;
  } else if (pairCovered < targetCount) {
    stageLabel = `${bestParentHits} / ${targetCount} — Cover missing IVs`;
    nextStepLabel =
      motherHits === 0 || fatherHits === 0
        ? "Add a second parent with a different target 31 IV to start combining."
        : "Swap one parent for a breeder covering a missing target 31 IV.";
  } else {
    stageLabel = `${bestParentHits} / ${targetCount} — Ready for ${targetCount}×31!`;
    nextStepLabel =
      sharedHits === 0
        ? `All ${targetCount} target IVs are covered. Hatching a ${bestParentHits}×31 for the other parent boosts odds further.`
        : `All ${targetCount} target IVs covered (${sharedHits} shared) — keep hatching for your ${targetCount}×31!`;
  }

  return {
    targetCount,
    motherHits,
    fatherHits,
    bestParentHits,
    pairCovered,
    sharedHits,
    missingStats,
    stage: bestParentHits,
    stageLabel,
    nextStepLabel,
    nextMilestone,
  };
}

export function createBreedingGoal(
  input: Pick<
    BreedingGoal,
    "pokemonId" | "game" | "natureId" | "eggMoveIds" | "targetIvs"
  >,
  now = Date.now(),
): BreedingGoal {
  const id = `bg-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    pokemonId: input.pokemonId,
    game: input.game,
    natureId: input.natureId,
    eggMoveIds: [...input.eggMoveIds],
    targetIvs: [...input.targetIvs],
    motherIvs: [],
    fatherIvs: [],
    everstone: input.game === "emerald" && input.natureId !== null,
    eggMovesDone: input.eggMoveIds.length === 0,
    natureDone: input.natureId === null,
    eggsHatched: 0,
    createdAt: now,
  };
}

export function createSavedBreeder(
  input: Pick<
    SavedBreeder,
    "pokemonId" | "gender" | "perfectIvs" | "natureId" | "note"
  >,
  now = Date.now(),
): SavedBreeder {
  const id = `br-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    pokemonId: input.pokemonId,
    gender: input.gender,
    perfectIvs: [...input.perfectIvs],
    natureId: input.natureId,
    note: input.note.trim(),
    createdAt: now,
  };
}

/** Allowed genders for a Gen 3 species based on its raw genderRatio (0/254/255/1..253). */
export function allowedBreederGenders(genderRatio: number): BreederGender[] {
  if (genderRatio === 255) return ["genderless"];
  if (genderRatio === 254) return ["female"];
  if (genderRatio === 0) return ["male"];
  return ["male", "female"];
}

/** Sensible default gender for a saved breeder (Male by default since males cover Egg Groups). */
export function defaultBreederGender(genderRatio: number): BreederGender {
  return allowedBreederGenders(genderRatio)[0]!;
}

export function toggleStatInList(list: readonly Stat[], stat: Stat): Stat[] {
  return list.includes(stat) ? list.filter((s) => s !== stat) : [...list, stat];
}

function cleanStats(raw: unknown): Stat[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<Stat>();
  for (const item of raw) {
    if (typeof item === "string" && VALID_STATS.has(item)) {
      seen.add(item as Stat);
    }
  }
  return [...seen];
}

export function parseBreedingGoals(raw: string | null): BreedingGoal[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const goals: BreedingGoal[] = [];
    for (const g of parsed) {
      if (
        !g ||
        typeof g !== "object" ||
        typeof g.id !== "string" ||
        typeof g.pokemonId !== "number" ||
        !VALID_GAMES.has(g.game)
      ) {
        continue;
      }
      goals.push({
        id: g.id,
        pokemonId: g.pokemonId,
        game: g.game,
        natureId: typeof g.natureId === "number" ? g.natureId : null,
        eggMoveIds: Array.isArray(g.eggMoveIds)
          ? g.eggMoveIds.filter(
              (x: unknown): x is number => typeof x === "number",
            )
          : [],
        targetIvs: cleanStats(g.targetIvs),
        motherIvs: cleanStats(g.motherIvs),
        fatherIvs: cleanStats(g.fatherIvs),
        everstone: Boolean(g.everstone),
        eggMovesDone: Boolean(g.eggMovesDone),
        natureDone: Boolean(g.natureDone),
        eggsHatched:
          typeof g.eggsHatched === "number"
            ? Math.max(0, Math.floor(g.eggsHatched))
            : 0,
        createdAt: typeof g.createdAt === "number" ? g.createdAt : Date.now(),
      });
    }
    return goals;
  } catch {
    return [];
  }
}

export function serializeBreedingGoals(goals: BreedingGoal[]): string {
  return JSON.stringify(goals);
}

export function parseSavedBreeders(raw: string | null): SavedBreeder[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedBreeder[] = [];
    for (const b of parsed) {
      if (
        !b ||
        typeof b !== "object" ||
        typeof b.id !== "string" ||
        typeof b.pokemonId !== "number" ||
        typeof b.gender !== "string" ||
        !VALID_GENDERS.has(b.gender)
      ) {
        continue;
      }
      out.push({
        id: b.id,
        pokemonId: b.pokemonId,
        gender: b.gender as BreederGender,
        perfectIvs: cleanStats(b.perfectIvs),
        natureId: typeof b.natureId === "number" ? b.natureId : null,
        note: typeof b.note === "string" ? b.note : "",
        createdAt: typeof b.createdAt === "number" ? b.createdAt : Date.now(),
      });
    }
    return out;
  } catch {
    return [];
  }
}

export function serializeSavedBreeders(breeders: SavedBreeder[]): string {
  return JSON.stringify(breeders);
}
