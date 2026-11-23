import type { EggGroup, LearnMethod, PokemonType } from "@/db/schema";
import { titleCase } from "@/lib/pokemon-format";

export type BreedingSpecies = {
  id: number;
  name: string;
  type1: PokemonType;
  type2: PokemonType | null;
  /** 0 = always male, 254 = always female, 255 = genderless. */
  genderRatio: number;
  eggGroup1: EggGroup;
  eggGroup2: EggGroup | null;
};

export type EvolutionEdge = {
  from: number;
  to: number;
};

export type DirectLearn = {
  pokemonId: number;
  method: Exclude<LearnMethod, "egg">;
  level: number;
  machine: string | null;
};

export type FatherLearn = {
  method: Exclude<LearnMethod, "egg"> | "sketch";
  level: number;
  machine: string | null;
  /** Set when a breedable species inherits a direct move from a baby pre-evo. */
  learnedFrom: string | null;
};

export type DirectFather = {
  species: BreedingSpecies;
  learn: FatherLearn;
  /** True if this species (or an ancestor/evolution? this species) is obtainable in the current game. */
  inGame: boolean;
};

export type ChainStep = {
  father: BreedingSpecies;
  /** Only set on the first step: how the starting father learns the move. */
  learn: FatherLearn | null;
  /** Mother species to pair with `father` (e.g. Pikachu for Pichu, Illumise for Volbeat). */
  mother: BreedingSpecies;
  /** Species that hatches from the egg. */
  hatches: BreedingSpecies;
  /**
   * When the hatched Pokémon is a baby (Undiscovered egg group) and must
   * evolve before breeding the next step (e.g. Pichu → Pikachu).
   */
  evolveTo: BreedingSpecies | null;
  /** Held item required on the mother, if any (e.g. "Sea Incense" for Azurill). */
  incense: string | null;
};

export type BreedingChain = {
  steps: ChainStep[];
  usesSmeargle: boolean;
  /** True when every species needed in the chain can be obtained in the current game. */
  allInGame: boolean;
};

export type MotherInfo = {
  /** The species that actually owns the egg move (e.g. Charmander for Charizard, Azurill for Azumarill's Encore). */
  eggSpecies: BreedingSpecies;
  /** Valid female parents that produce `eggSpecies`, empty if Ditto-only (Tyrogue). */
  mothers: BreedingSpecies[];
  /** Breedable egg groups of the mother (empty if Ditto-only). */
  eggGroups: EggGroup[];
  /** True when the egg species' line is always male and must breed with Ditto (Tyrogue). */
  dittoOnly: boolean;
  /** Required held item on the mother (e.g. "Sea Incense" for Azurill). */
  incense: string | null;
  /** Plain-English summary of who to put in the Day Care as the mother. */
  note: string;
};

export type EggMoveBreedingPlan = {
  target: BreedingSpecies;
  mother: MotherInfo;
  /** Direct non-Smeargle fathers (or male line members + Ditto for Tyrogue). */
  directFathers: DirectFather[];
  /** Non-null when Smeargle can Sketch the move and pass it directly (Field egg group). */
  smeargleFather: DirectFather | null;
  /**
   * Shortest chain-breeding paths. Populated when there is no non-Smeargle
   * direct father obtainable in the current game.
   */
  chains: BreedingChain[];
  /** True if no breeding path exists in this game (even via Smeargle or chains). */
  impossible: boolean;
};

export const SMEARGLE_ID = 235;
export const DITTO_ID = 132;
const NIDORAN_F_ID = 29;
const NIDORAN_M_ID = 32;
const MARILL_ID = 183;
const AZURILL_ID = 298;
const VOLBEAT_ID = 313;
const ILLUMISE_ID = 314;
const WYNAUT_ID = 360;
const STRUGGLE_MOVE_ID = 165;

const METHOD_RANK: Record<FatherLearn["method"], number> = {
  level: 0,
  machine: 1,
  tutor: 2,
  sketch: 3,
};

/** Egg groups that can actually breed (excludes Undiscovered and Ditto). */
export function breedableGroups(species: BreedingSpecies): EggGroup[] {
  const groups: EggGroup[] = [];
  if (species.eggGroup1 !== "undiscovered" && species.eggGroup1 !== "ditto")
    groups.push(species.eggGroup1);
  if (
    species.eggGroup2 &&
    species.eggGroup2 !== "undiscovered" &&
    species.eggGroup2 !== "ditto" &&
    species.eggGroup2 !== species.eggGroup1
  ) {
    groups.push(species.eggGroup2);
  }
  return groups;
}

/** Gen 3: only a breedable species that can be male can pass down egg moves. */
export function canBeFather(species: BreedingSpecies): boolean {
  return (
    species.genderRatio !== 254 &&
    species.genderRatio !== 255 &&
    breedableGroups(species).length > 0
  );
}

/** Gen 3: a breedable species that can be female can lay eggs of its line. */
export function canBeMother(species: BreedingSpecies): boolean {
  return (
    species.genderRatio !== 0 &&
    species.genderRatio !== 255 &&
    breedableGroups(species).length > 0
  );
}

export function sharesEggGroup(
  a: BreedingSpecies,
  b: BreedingSpecies,
): boolean {
  const ga = breedableGroups(a);
  const gb = breedableGroups(b);
  return ga.some((g) => gb.includes(g));
}

function compareLearn(a: FatherLearn, b: FatherLearn): number {
  return (
    METHOD_RANK[a.method] - METHOD_RANK[b.method] ||
    a.level - b.level ||
    (a.learnedFrom ? 1 : 0) - (b.learnedFrom ? 1 : 0)
  );
}

/** Short label for how a father learns a move, e.g. "Lv 50", "TM26", "Tutor", "Sketch". */
export function formatFatherLearn(learn: FatherLearn): string {
  if (learn.method === "sketch") return "Sketch";
  if (learn.method === "tutor") return "Move Tutor";
  if (learn.method === "machine") return learn.machine ?? "TM/HM";
  return learn.level <= 1 ? "Lv 1" : `Lv ${learn.level}`;
}

export function formatEggGroups(groups: EggGroup[]): string {
  return groups.map(titleCase).join(" · ");
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  if (names.length === 2) return `${names[0]} or ${names[1]}`;
  return `${names.slice(0, -1).join(", ")}, or ${names[names.length - 1]}`;
}

/**
 * Computes every way to breed `moveId` onto `targetId` under Gen 3's Day Care
 * rules (only the father passes egg moves; baby Pokémon must evolve to breed;
 * Nidoran♂ hatches from Nidoran♀; Volbeat hatches from Illumise; Azurill needs
 * Sea Incense; Tyrogue's all-male line breeds with Ditto).
 */
export function planEggMoveBreeding({
  targetId,
  moveId,
  speciesList,
  evolutions,
  directLearns,
  eggMoveOwners,
  inGameIds,
}: {
  targetId: number;
  moveId: number;
  speciesList: BreedingSpecies[];
  evolutions: EvolutionEdge[];
  directLearns: DirectLearn[];
  /** Species IDs that have `moveId` in their own Gen 3 egg-move list. */
  eggMoveOwners: Set<number>;
  /** Species IDs obtainable (wild or one-time) in the current game. */
  inGameIds: Set<number>;
}): EggMoveBreedingPlan | null {
  const byId = new Map(speciesList.map((s) => [s.id, s]));
  const target = byId.get(targetId);
  if (!target) return null;

  const evoFrom = new Map<number, number[]>();
  const evoTo = new Map<number, number[]>();
  for (const e of evolutions) {
    evoFrom.set(e.from, [...(evoFrom.get(e.from) ?? []), e.to]);
    evoTo.set(e.to, [...(evoTo.get(e.to) ?? []), e.from]);
  }

  /** [id, parent, grandparent, …] */
  const ancestorsOf = (id: number): number[] => {
    const out = [id];
    let cur = id;
    while (true) {
      const prev = evoTo.get(cur)?.[0];
      if (prev === undefined || out.includes(prev)) break;
      out.push(prev);
      cur = prev;
    }
    return out;
  };

  /** BFS descendants starting with `id` itself (closest stages first). */
  const descendantsOf = (id: number): number[] => {
    const out: number[] = [];
    const queue = [id];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (out.includes(cur)) continue;
      out.push(cur);
      for (const nxt of evoFrom.get(cur) ?? []) queue.push(nxt);
    }
    return out;
  };

  /** Whole evolution family (base + all descendants), to check in-game availability. */
  const lineInGame = (id: number): boolean => {
    const ancs = ancestorsOf(id);
    const root = ancs[ancs.length - 1]!;
    return descendantsOf(root).some((pid) => inGameIds.has(pid));
  };

  // Find which stage in `target`'s ancestor chain actually owns this egg move
  // (e.g. Marill vs Azurill for Azumarill; Charmander for Charizard).
  const eggSpeciesId = ancestorsOf(targetId).find((id) =>
    eggMoveOwners.has(id),
  );
  if (eggSpeciesId === undefined) return null;

  const motherInfoFor = (eggId: number): MotherInfo => {
    const egg = byId.get(eggId)!;
    if (eggId === NIDORAN_M_ID) {
      const mom = byId.get(NIDORAN_F_ID)!;
      return {
        eggSpecies: egg,
        mothers: [mom],
        eggGroups: breedableGroups(mom),
        dittoOnly: false,
        incense: null,
        note: "Breed a female Nidoran♀ (50% chance the egg is Nidoran♂; Nidorina and Nidoqueen can't breed).",
      };
    }
    if (eggId === VOLBEAT_ID) {
      const mom = byId.get(ILLUMISE_ID)!;
      return {
        eggSpecies: egg,
        mothers: [mom],
        eggGroups: breedableGroups(mom),
        dittoOnly: false,
        incense: null,
        note: "Breed a female Illumise (50% chance the egg is Volbeat).",
      };
    }
    const desc = descendantsOf(eggId)
      .map((id) => byId.get(id)!)
      .filter(Boolean);
    const mothers = desc.filter(canBeMother);
    const eggGroups = [...new Set(mothers.flatMap((m) => breedableGroups(m)))];
    const incense =
      eggId === AZURILL_ID
        ? "Sea Incense"
        : eggId === WYNAUT_ID
          ? "Lax Incense"
          : null;

    if (mothers.length === 0) {
      const maleEvolutions = desc.filter(canBeFather).map((s) => s.name);
      return {
        eggSpecies: egg,
        mothers: [],
        eggGroups: [],
        dittoOnly: true,
        incense,
        note:
          maleEvolutions.length > 0
            ? `${egg.name}'s line is always male — breed a male ${joinNames(maleEvolutions)} with Ditto.`
            : `${egg.name} can only breed with Ditto.`,
      };
    }

    const motherNames = joinNames(mothers.map((m) => m.name));
    let note: string;
    if (eggId === AZURILL_ID) {
      note = `Breed a female ${motherNames} holding Sea Incense (Azurill is a baby Pokémon and can't breed).`;
    } else if (eggId === MARILL_ID) {
      note = `Breed a female ${motherNames} without Sea Incense (holding Sea Incense hatches Azurill instead).`;
    } else if (eggId === NIDORAN_F_ID) {
      note =
        "Breed a female Nidoran♀ (Nidorina and Nidoqueen are in the Undiscovered group and can't breed).";
    } else if (!canBeMother(egg)) {
      note = `${egg.name} is a baby Pokémon and can't breed — use a female ${motherNames}.`;
    } else {
      note = `Breed a female ${motherNames}.`;
    }
    return {
      eggSpecies: egg,
      mothers,
      eggGroups,
      dittoOnly: false,
      incense,
      note,
    };
  };

  // --- Direct learners ----------------------------------------------------
  const directBySpecies = new Map<number, DirectLearn[]>();
  for (const l of directLearns) {
    directBySpecies.set(l.pokemonId, [
      ...(directBySpecies.get(l.pokemonId) ?? []),
      l,
    ]);
  }

  /** Best direct learn for a breedable father `pid` (checking its ancestors too). */
  const bestDirectLearn = (pid: number): FatherLearn | null => {
    let best: FatherLearn | null = null;
    for (const ancId of ancestorsOf(pid)) {
      const learns = directBySpecies.get(ancId);
      if (!learns) continue;
      const fromName = ancId === pid ? null : byId.get(ancId)!.name;
      for (const l of learns) {
        const candidate: FatherLearn = {
          method: l.method,
          level: l.level,
          machine: l.machine,
          learnedFrom: fromName,
        };
        if (!best || compareLearn(candidate, best) < 0) best = candidate;
      }
    }
    return best;
  };

  // Compute all raw direct fathers, then drop evolved stages whose breedable
  // ancestor already learns the move by an equal-or-better method.
  const rawDirect = new Map<number, FatherLearn>();
  for (const s of speciesList) {
    if (!canBeFather(s)) continue;
    const learn = bestDirectLearn(s.id);
    if (learn) rawDirect.set(s.id, learn);
  }

  const collapsedDirect = new Map<number, FatherLearn>();
  for (const [pid, learn] of rawDirect) {
    const dominated = ancestorsOf(pid)
      .slice(1)
      .some((ancId) => {
        const ancLearn = rawDirect.get(ancId);
        return (
          ancLearn !== undefined &&
          METHOD_RANK[ancLearn.method] <= METHOD_RANK[learn.method]
        );
      });
    if (!dominated) collapsedDirect.set(pid, learn);
  }

  const mother = motherInfoFor(eggSpeciesId);

  // --- Direct fathers for the target -------------------------------------
  const sortFathers = (a: DirectFather, b: DirectFather) =>
    Number(b.inGame) - Number(a.inGame) ||
    compareLearn(a.learn, b.learn) ||
    a.species.id - b.species.id;

  const directFathers: DirectFather[] = [];
  if (mother.dittoOnly) {
    for (const pid of descendantsOf(eggSpeciesId)) {
      const learn = collapsedDirect.get(pid);
      if (!learn) continue;
      directFathers.push({
        species: byId.get(pid)!,
        learn,
        inGame: lineInGame(pid),
      });
    }
  } else {
    for (const [pid, learn] of collapsedDirect) {
      const s = byId.get(pid)!;
      if (mother.eggGroups.some((g) => breedableGroups(s).includes(g))) {
        directFathers.push({
          species: s,
          learn,
          inGame: lineInGame(pid),
        });
      }
    }
  }
  directFathers.sort(sortFathers);

  // Smeargle can Sketch any Gen 3 move (except Struggle) and pass it directly
  // to any Pokémon in the Field egg group.
  const smeargle = byId.get(SMEARGLE_ID) ?? null;
  const smeargleFather: DirectFather | null =
    !mother.dittoOnly &&
    smeargle &&
    moveId !== STRUGGLE_MOVE_ID &&
    mother.eggGroups.includes("field")
      ? {
          species: smeargle,
          learn: {
            method: "sketch",
            level: 1,
            machine: null,
            learnedFrom: null,
          },
          inGame: inGameIds.has(SMEARGLE_ID),
        }
      : null;

  // --- Chain breeding -----------------------------------------------------
  // Compute shortest chains when there is no non-Smeargle direct father
  // obtainable in the current game (either none exist at all, only Smeargle
  // exists, or the only direct father requires trading).
  const hasInGameDirect = directFathers.some((f) => f.inGame);
  const chains =
    mother.dittoOnly || hasInGameDirect
      ? []
      : findChains({
          targetEggId: eggSpeciesId,
          targetMother: mother,
          byId,
          eggMoveOwners,
          collapsedDirect,
          motherInfoFor,
          descendantsOf,
          lineInGame,
          smeargle:
            smeargleFather === null && moveId !== STRUGGLE_MOVE_ID
              ? smeargle
              : null,
          inGameIds,
        });

  const impossible =
    directFathers.length === 0 &&
    smeargleFather === null &&
    chains.length === 0;

  return {
    target,
    mother,
    directFathers,
    smeargleFather,
    chains,
    impossible,
  };
}

/**
 * Finds shortest multi-step breeding chains (2–4 steps) to pass a move to
 * `targetEggId`. Prefers chains without Smeargle; falls back to Smeargle
 * chains only when no non-Smeargle chain exists (e.g. Shellder/Corsola +
 * Icicle Spear).
 */
function findChains({
  targetEggId,
  targetMother,
  byId,
  eggMoveOwners,
  collapsedDirect,
  motherInfoFor,
  descendantsOf,
  lineInGame,
  smeargle,
  inGameIds,
}: {
  targetEggId: number;
  targetMother: MotherInfo;
  byId: Map<number, BreedingSpecies>;
  eggMoveOwners: Set<number>;
  collapsedDirect: Map<number, FatherLearn>;
  motherInfoFor: (eggId: number) => MotherInfo;
  descendantsOf: (id: number) => number[];
  lineInGame: (id: number) => boolean;
  smeargle: BreedingSpecies | null;
  inGameIds: Set<number>;
}): BreedingChain[] {
  const MAX_CHAINS = 8;

  // Precompute breedable intermediate egg species (those that can hatch a male
  // capable of breeding further, possibly after evolving a baby).
  type Intermediate = {
    eggId: number;
    motherInfo: MotherInfo;
    /** Lowest breedable male species produced from this egg (usually eggId itself). */
    nextFather: BreedingSpecies;
    /** Non-null if `eggId` is a baby that must evolve to `nextFather`. */
    evolveTo: BreedingSpecies | null;
  };
  const intermediates: Intermediate[] = [];
  for (const eggId of eggMoveOwners) {
    if (eggId === targetEggId) continue;
    const mInfo = motherInfoFor(eggId);
    if (mInfo.mothers.length === 0) continue;
    const desc = descendantsOf(eggId)
      .map((id) => byId.get(id)!)
      .filter(Boolean);
    const nextFather = desc.find(canBeFather);
    if (!nextFather) continue;
    intermediates.push({
      eggId,
      motherInfo: mInfo,
      nextFather,
      evolveTo: nextFather.id === eggId ? null : nextFather,
    });
  }

  const search = (allowSmeargle: boolean): BreedingChain[] => {
    // Node state: a father species `fatherId` that knows the move at depth `steps.length`
    type Node = {
      father: BreedingSpecies;
      learn: FatherLearn | null; // non-null at depth 0 (starting direct father)
      steps: ChainStep[];
      visitedEggs: Set<number>;
      usesSmeargle: boolean;
    };

    const initial: Node[] = [];
    for (const [pid, learn] of collapsedDirect) {
      initial.push({
        father: byId.get(pid)!,
        learn,
        steps: [],
        visitedEggs: new Set(),
        usesSmeargle: false,
      });
    }
    if (allowSmeargle && smeargle) {
      initial.push({
        father: smeargle,
        learn: { method: "sketch", level: 1, machine: null, learnedFrom: null },
        steps: [],
        visitedEggs: new Set(),
        usesSmeargle: true,
      });
    }

    // BFS by chain length (2 steps, then 3 steps, then 4 steps).
    // Keep best distance to reach each intermediate father so we don't explore cycles.
    const bestDist = new Map<number, number>();
    for (const n of initial) bestDist.set(n.father.id, 0);

    let frontier: Node[] = initial;
    const found: BreedingChain[] = [];

    for (let depth = 1; depth <= 3; depth++) {
      const nextFrontier: Node[] = [];
      for (const node of frontier) {
        const fGroups = breedableGroups(node.father);
        for (const inter of intermediates) {
          if (node.visitedEggs.has(inter.eggId)) continue;
          if (!inter.motherInfo.eggGroups.some((g) => fGroups.includes(g)))
            continue;
          const prevBest = bestDist.get(inter.nextFather.id);
          if (prevBest !== undefined && prevBest < depth) continue;

          const step: ChainStep = {
            father: node.father,
            learn: node.steps.length === 0 ? node.learn : null,
            mother: inter.motherInfo.mothers[0]!,
            hatches: inter.motherInfo.eggSpecies,
            evolveTo: inter.evolveTo,
            incense: inter.motherInfo.incense,
          };
          const steps = [...node.steps, step];

          // Can `inter.nextFather` now breed directly with `targetMother`?
          if (
            targetMother.eggGroups.some((g) =>
              breedableGroups(inter.nextFather).includes(g),
            )
          ) {
            const finalStep: ChainStep = {
              father: inter.nextFather,
              learn: null,
              mother: targetMother.mothers[0]!,
              hatches: targetMother.eggSpecies,
              evolveTo: null,
              incense: targetMother.incense,
            };
            const fullSteps = [...steps, finalStep];
            const allInGame = fullSteps.every((st, idx) => {
              const fatherOk =
                idx === 0
                  ? st.father.id === SMEARGLE_ID
                    ? inGameIds.has(SMEARGLE_ID)
                    : lineInGame(st.father.id)
                  : true;
              const motherOk =
                idx < fullSteps.length - 1 ? lineInGame(st.mother.id) : true;
              return fatherOk && motherOk;
            });
            found.push({
              steps: fullSteps,
              usesSmeargle: node.usesSmeargle,
              allInGame,
            });
          } else if (depth < 3) {
            bestDist.set(inter.nextFather.id, depth);
            const visited = new Set(node.visitedEggs);
            visited.add(inter.eggId);
            nextFrontier.push({
              father: inter.nextFather,
              learn: null,
              steps,
              visitedEggs: visited,
              usesSmeargle: node.usesSmeargle,
            });
          }
        }
      }
      if (found.length > 0) break;
      frontier = nextFrontier;
      if (frontier.length === 0) break;
    }

    // Deduplicate and rank chains: in-game first, then easiest starting learn method.
    const seen = new Set<string>();
    return found
      .sort((a, b) => {
        const la = a.steps[0]!.learn!;
        const lb = b.steps[0]!.learn!;
        return (
          Number(b.allInGame) - Number(a.allInGame) ||
          Number(a.usesSmeargle) - Number(b.usesSmeargle) ||
          compareLearn(la, lb) ||
          a.steps[0]!.father.id - b.steps[0]!.father.id ||
          a.steps[1]!.father.id - b.steps[1]!.father.id
        );
      })
      .filter((c) => {
        const key = c.steps
          .map((s) => `${s.father.id}>${s.hatches.id}`)
          .join("|");
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, MAX_CHAINS);
  };

  const withoutSmeargle = search(false);
  if (withoutSmeargle.length > 0) return withoutSmeargle;
  return search(true);
}
