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

const VALID_GAMES = new Set<string>(GAMES);
const VALID_STATS = new Set<string>(STATS);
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
