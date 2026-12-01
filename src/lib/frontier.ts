/**
 * Battle Frontier rules from pokeemerald (battle_tower.c, frontier_util.c),
 * as pure functions. The importer checks these constants against pret.
 *
 * Applies to the Battle Tower, Palace and Arena, which pick trainers and
 * build their teams the same way; the Battle Factory's own rules are at the
 * end.
 */
import type { FrontierLevelMode, FrontierSymbol, Stat } from "@/db/schema";

import { calculateStats, uniformSpread, type StatSpread } from "./stats";

/** FRONTIER_STAGES_PER_CHALLENGE */
export const BATTLES_PER_CHALLENGE = 7;
/** The last challenge with its own trainer range; later ones reuse it. */
export const LAST_RANGED_CHALLENGE = 7;
/** FRONTIER_MAX_LEVEL_50 */
export const LEVEL_50 = 50;
/** FRONTIER_MIN_LEVEL_OPEN: open-level opponents are never below this. */
export const MIN_OPEN_LEVEL = 60;
/** MAX_FRIENDSHIP; Pokémon that know Frustration get 0 instead. */
export const MAX_FRIENDSHIP = 255;

export type LevelMode = FrontierLevelMode;

/**
 * Where battle `battle` (1 = the first battle of a streak) falls: its
 * challenge (0 = battles 1–7) and whether it's the challenge's 7th battle,
 * which draws from a harder trainer range.
 */
export function battlePosition(battle: number): {
  challenge: number;
  /** Challenge whose trainer range applies (challenges after 7 reuse 7). */
  rangeChallenge: number;
  battleInChallenge: number;
  lastBattle: boolean;
} {
  if (!Number.isInteger(battle) || battle < 1) {
    throw new RangeError(`Battle numbers start at 1, got ${battle}`);
  }
  const winStreak = battle - 1;
  const challenge = Math.floor(winStreak / BATTLES_PER_CHALLENGE);
  const battleInChallenge = (winStreak % BATTLES_PER_CHALLENGE) + 1;
  return {
    challenge,
    rangeChallenge: Math.min(challenge, LAST_RANGED_CHALLENGE),
    battleInChallenge,
    lastBattle: battleInChallenge === BATTLES_PER_CHALLENGE,
  };
}

/**
 * Opponents' level: 50 in Level 50 mode; in Open Level, the highest level in
 * the player's party, but at least 60 (GetFrontierEnemyMonLevel).
 */
export function opponentLevel(
  mode: LevelMode,
  highestPartyLevel = MIN_OPEN_LEVEL,
): number {
  if (mode === "50") return LEVEL_50;
  return Math.max(highestPartyLevel, MIN_OPEN_LEVEL);
}

export type BrainSchedule = {
  silverAt: number;
  goldAt: number;
  repeatEvery: number;
  streakOffset: number;
};

/**
 * Whether the Frontier Brain is fought at battle `battle`, and with which
 * team (GetFrontierBrainStatus + GetFronterBrainSymbol). `symbolsWon` is how
 * many of the facility's Symbols the player already has (0, 1 or 2). Brains
 * only appear in single battles.
 */
export function brainBattle(
  schedule: BrainSchedule,
  battle: number,
  symbolsWon: 0 | 1 | 2,
): FrontierSymbol | null {
  const streak = battle - 1 + schedule.streakOffset;
  if (symbolsWon === 0) return streak === schedule.silverAt ? "silver" : null;
  if (symbolsWon === 1) return streak === schedule.goldAt ? "gold" : null;
  if (streak === schedule.silverAt) return "silver";
  if (
    streak >= schedule.goldAt &&
    (streak - schedule.goldAt) % schedule.repeatEvery === 0
  ) {
    return "gold";
  }
  return null;
}

/**
 * A Frontier Pokémon's actual stats: every IV is the trainer's fixed IV, the
 * EVs and nature come from the set.
 */
export function frontierStats(
  set: {
    baseStats: StatSpread;
    evs: StatSpread;
    increasedStat: Stat | null;
    decreasedStat: Stat | null;
  },
  level: number,
  fixedIv: number,
): StatSpread {
  return calculateStats({
    base: set.baseStats,
    level,
    ivs: uniformSpread(fixedIv),
    evs: set.evs,
    nature: {
      increasedStat: set.increasedStat,
      decreasedStat: set.decreasedStat,
    },
  });
}

/**
 * Whether one set can be picked from each `group` without repeating any
 * non-null held item (Gen 3 Frontier teams never share a held item).
 */
function canPickDistinctItems(
  groups: (number | null)[][],
  used: Set<number>,
  index = 0,
): boolean {
  if (index === groups.length) return true;
  const tried = new Set<number | null>();
  for (const itemId of groups[index]!) {
    if (tried.has(itemId)) continue;
    tried.add(itemId);
    if (itemId === null) {
      if (canPickDistinctItems(groups, used, index + 1)) return true;
    } else if (!used.has(itemId)) {
      used.add(itemId);
      const ok = canPickDistinctItems(groups, used, index + 1);
      used.delete(itemId);
      if (ok) return true;
    }
  }
  return false;
}

/**
 * Narrows the predictor by the Pokémon the opponent has already sent out.
 * A trainer's Pokémon all come from that trainer's own list of sets, with
 * no repeated species and no repeated held item (`FillFrontierTrainerParty`).
 * Only trainers who can field every seen species with distinct held items
 * remain, and any set whose held item cannot coexist with the seen species
 * for a trainer is dropped for that trainer.
 */
export function narrowBySeen<
  S extends {
    pokemonId: number;
    trainerIds: number[];
    possibleIvs: number[];
    itemId?: number | null;
  },
>(
  sets: S[],
  seen: number[],
  ivOf: (trainerId: number) => number | undefined,
): { trainerIds: number[]; sets: S[] } {
  const allTrainers = new Set(sets.flatMap((s) => s.trainerIds));
  if (seen.length === 0) {
    return {
      trainerIds: [...allTrainers].sort((a, b) => a - b),
      sets,
    };
  }

  // Deduplicate seen species while preserving order.
  const seenSpecies = [...new Set(seen)];
  const seenSet = new Set(seenSpecies);

  // For each trainer, map seen species -> candidate held itemIds (null = no item).
  const byTrainer = new Map<number, Map<number, (number | null)[]>>();
  for (const s of sets) {
    if (!seenSet.has(s.pokemonId)) continue;
    const itemId = s.itemId ?? null;
    for (const t of s.trainerIds) {
      let map = byTrainer.get(t);
      if (!map) {
        map = new Map();
        byTrainer.set(t, map);
      }
      let items = map.get(s.pokemonId);
      if (!items) {
        items = [];
        map.set(s.pokemonId, items);
      }
      items.push(itemId);
    }
  }

  const fitting = new Set<number>();
  for (const t of allTrainers) {
    const map = byTrainer.get(t);
    if (!map) continue;
    const groups: (number | null)[][] = [];
    let hasAll = true;
    for (const sp of seenSpecies) {
      const items = map.get(sp);
      if (!items || items.length === 0) {
        hasAll = false;
        break;
      }
      groups.push(items);
    }
    if (hasAll && canPickDistinctItems(groups, new Set())) {
      fitting.add(t);
    }
  }

  const trainerIds = [...fitting].sort((a, b) => a - b);
  return {
    trainerIds,
    sets: sets
      .map((s) => {
        const itemId = s.itemId ?? null;
        const mine = s.trainerIds.filter((t) => {
          if (!fitting.has(t)) return false;
          const map = byTrainer.get(t)!;
          // Other seen species (excluding this set's own species if it was seen)
          // must still be assignable without colliding with this set's itemId.
          const otherGroups = seenSpecies
            .filter((sp) => sp !== s.pokemonId)
            .map((sp) => map.get(sp)!);
          const used = itemId === null ? new Set<number>() : new Set([itemId]);
          return canPickDistinctItems(otherGroups, used);
        });
        return {
          ...s,
          trainerIds: mine,
          possibleIvs: [
            ...new Set(mine.map(ivOf).filter((iv) => iv !== undefined)),
          ].sort((x, y) => x - y),
        };
      })
      .filter((s) => s.trainerIds.length > 0),
  };
}

// ---------------------------------------------------------------------------
// Battle Factory (battle_factory.c)
// ---------------------------------------------------------------------------

/** Rows in sFixedIVTable; the game clamps to the last row, with an off-by-one. */
export const FACTORY_IV_ROWS = 8;
/** FillFactoryBrainParty uses the IV row two challenges ahead. */
export const FACTORY_BRAIN_IV_OFFSET = 2;

export type FactoryIvRow = {
  challenge: number;
  iv: number;
  lastBattleIv: number;
};

/**
 * GetFactoryMonFixedIV: the IV for an IV-table row and battle. Rows past the
 * end clamp to the last one, but the check is `>` instead of `>=`, so row 8
 * reads past the table; pret notes that value is above 31, which the game
 * treats as random IVs. Returns null for random.
 */
export function factoryFixedIv(
  table: FactoryIvRow[],
  row: number,
  lastBattle: boolean,
): number | null {
  if (row === FACTORY_IV_ROWS) return null;
  const r = table[Math.min(row, FACTORY_IV_ROWS - 1)];
  if (!r) throw new Error(`No Factory IV row ${row}`);
  return lastBattle ? r.lastBattleIv : r.iv;
}

/**
 * IVs of a regular Factory opponent's Pokémon. A bug in
 * FillFactoryFrontierTrainerParty picks the IV row from the player's
 * *Battle Tower Level 50* win streak (same singles/doubles mode), not the
 * Factory streak; the 7th Factory battle of a challenge uses the higher IV.
 */
export function factoryOpponentIv(
  table: FactoryIvRow[],
  towerLevel50Wins: number,
  factoryBattle: number,
): number | null {
  const row = Math.floor(towerLevel50Wins / BATTLES_PER_CHALLENGE);
  return factoryFixedIv(table, row, battlePosition(factoryBattle).lastBattle);
}

/** IVs of the Factory Head's (Noland's) Pokémon at Factory battle `battle`. */
export function factoryBrainIv(
  table: FactoryIvRow[],
  battle: number,
): number | null {
  const { challenge } = battlePosition(battle);
  return factoryFixedIv(table, challenge + FACTORY_BRAIN_IV_OFFSET, false);
}

// ---------------------------------------------------------------------------
// Battle Pike (battle_pike.c) and Battle Pyramid (battle_pyramid.c)
// ---------------------------------------------------------------------------

/** NUM_PIKE_ROOMS: the Pike streak counts rooms, 14 per challenge. */
export const PIKE_ROOMS_PER_CHALLENGE = 14;
/** TOTAL_PYRAMID_ROUNDS: the Pyramid's wild tables cycle after this many. */
export const PYRAMID_ROUNDS = 20;

/**
 * GetBattlePikeWildMonHeaderId: which wild table the Pike uses after
 * `roomsCleared` rooms (up to 20 challenges' worth → 0, 40 → 1, 60 → 2).
 */
export function pikeWildTier(roomsCleared: number): number {
  const challenges = roomsCleared / PIKE_ROOMS_PER_CHALLENGE;
  if (challenges <= 20) return 0;
  if (challenges <= 40) return 1;
  if (challenges <= 60) return 2;
  return 3;
}

/**
 * A Pike wild Pokémon's level: 50 − levelDelta in Level 50. In Open Level,
 * the highest level in the party − levelDelta, but at least 60; if the party
 * is below 60 the game skips the delta entirely and uses 60.
 */
export function pikeWildLevel(
  mode: LevelMode,
  levelDelta: number,
  highestPartyLevel = MIN_OPEN_LEVEL,
): number {
  if (mode === "50") return LEVEL_50 - levelDelta;
  if (highestPartyLevel < MIN_OPEN_LEVEL) return MIN_OPEN_LEVEL;
  return Math.max(highestPartyLevel - levelDelta, MIN_OPEN_LEVEL);
}

/** The Pyramid round (wild table) after `floorsCleared` floors: cycles through 20. */
export function pyramidRound(floorsCleared: number): number {
  return Math.floor(floorsCleared / BATTLES_PER_CHALLENGE) % PYRAMID_ROUNDS;
}

/**
 * GenerateBattlePyramidWildMon: the level range of a Pyramid wild Pokémon,
 * ±5 around the listed level (Level 50) or around the opponent level minus
 * the listed value (Open Level).
 */
export function pyramidWildLevels(
  mode: LevelMode,
  listed: number,
  highestPartyLevel = MIN_OPEN_LEVEL,
): { min: number; max: number } {
  const centre =
    mode === "50" ? listed : opponentLevel(mode, highestPartyLevel) - listed;
  return { min: centre - 5, max: centre + 5 };
}

// ---------------------------------------------------------------------------
// Battle Dome (battle_dome.c)
// ---------------------------------------------------------------------------

/**
 * GetRandomScaledFrontierTrainerId (battle_tower.c): the trainer range a
 * challenge number and battle number draw from. The game takes the
 * challenge as a u8 (so it wraps after 255); after challenge 7 every battle
 * uses range 7, and battle 6 (FRONTIER_STAGES_PER_CHALLENGE − 1) uses the
 * harder table.
 */
export function scaledTrainerRange(
  challengeNum: number,
  battleNum: number,
): { challenge: number; lastBattle: boolean } {
  const challenge = challengeNum % 256;
  if (challenge > LAST_RANGED_CHALLENGE)
    return { challenge: LAST_RANGED_CHALLENGE, lastBattle: false };
  return { challenge, lastBattle: battleNum === BATTLES_PER_CHALLENGE - 1 };
}

/** The Battle Pike's rooms with a trainer battle. */
export const PIKE_TRAINER_ROOMS = ["single", "hard", "double"] as const;
export type PikeTrainerRoom = (typeof PIKE_TRAINER_ROOMS)[number];

/**
 * Battle Pike trainer rooms (PrepareOneTrainer / PrepareTwoTrainers in
 * battle_pike.c): the challenge is rooms cleared ÷ 14; a normal battle uses
 * battle 1's range, the hard battle room the 7th battle's. The double
 * battle room has two trainers from the normal range, one Pokémon each.
 */
export function pikeTrainerRange(roomsCleared: number, room: PikeTrainerRoom) {
  return scaledTrainerRange(
    Math.floor(roomsCleared / PIKE_ROOMS_PER_CHALLENGE),
    room === "hard" ? BATTLES_PER_CHALLENGE - 1 : 1,
  );
}

/**
 * Battle Pyramid trainers (GetUniqueTrainerId in battle_pyramid.c): the
 * challenge is floors cleared ÷ 7 and the floor is the battle number. So
 * floors 1–5 use the challenge's normal range, floor 6 its harder one (a
 * side effect of the floor standing in for the battle), and floor 7 the
 * next challenge's normal range.
 */
export function pyramidTrainerRange(floorsCleared: number, floor: number) {
  const challenge = Math.floor(floorsCleared / BATTLES_PER_CHALLENGE);
  return floor === BATTLES_PER_CHALLENGE
    ? scaledTrainerRange(challenge + 1, floor)
    : scaledTrainerRange(challenge, floor);
}

/** Of the 15 tournament opponents, this many come from the next range up. */
export const DOME_HARDER_OPPONENTS = 5;

/**
 * InitDomeTrainers: which trainer ranges (normal, not 7th-battle) the Dome's
 * opponents are drawn from. The index is the current win streak, which counts
 * tournaments won in a row (not battles / 7; capped at 999); 5 opponents use
 * the next one up. The game passes it to GetRandomScaledFrontierTrainerId as
 * a u8, so it wraps after 255; above 7 it uses range 7. Teams and IVs work
 * like the Battle Tower's (the importer checks both against battle_dome.c).
 */
export function domeRangeChallenges(streak: number): {
  regularChallenge: number;
  harderChallenge: number;
} {
  const toRange = (n: number) => Math.min(n % 256, LAST_RANGED_CHALLENGE);
  return {
    regularChallenge: toRange(streak),
    harderChallenge: toRange(streak + 1),
  };
}
