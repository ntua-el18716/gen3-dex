/**
 * The chance to snag a Shadow Pokémon with one ball. The rules are Emerald's
 * (Cmd_handleballthrow): Dragonfly Cave reports that Colosseum and XD use the
 * same formula, with the Shadow Pokémon's own catch rate. A Snag Ball keeps
 * the bonus of the ball it's made from.
 */
import type { PokemonType } from "@/db/schema";

import {
  BALL_MULTIPLIER,
  captureChance,
  type CaptureStatus,
} from "./catch-rate";
import { hpStat } from "./stats";

export type HpLeft = "full" | "half" | "quarter" | "one";

/** HP left out of `maxHp`; never below 1. */
export function hpLeft(maxHp: number, left: HpLeft): number {
  const hp = { full: maxHp, half: maxHp / 2, quarter: maxHp / 4, one: 1 };
  return Math.max(1, Math.floor(hp[left]));
}

/** Its maximum HP with a middling IV (15) and no EVs. */
export function typicalMaxHp(baseHp: number, level: number): number {
  return hpStat(baseHp, 15, 0, level);
}

type Target = {
  type1: PokemonType;
  type2: PokemonType | null;
  /** Its level in the battle. */
  battleLevel: number;
};

/** The balls worth showing for it, with their bonus ×10 as in the game. */
export function snagBalls({ type1, type2, battleLevel }: Target) {
  const isNetType = [type1, type2].some((t) => t === "water" || t === "bug");
  const nest = Math.max(10, 40 - battleLevel);
  return [
    { name: "Poké Ball", bonus: BALL_MULTIPLIER.poke },
    { name: "Great Ball", bonus: BALL_MULTIPLIER.great },
    { name: "Ultra Ball", bonus: BALL_MULTIPLIER.ultra },
    ...(isNetType ? [{ name: "Net Ball", bonus: 30 }] : []),
    ...(nest > 10 ? [{ name: "Nest Ball", bonus: nest }] : []),
    { name: "Timer Ball after 10 turns", bonus: 20 },
    { name: "Timer Ball after 30 turns", bonus: 40 },
    { name: "Repeat Ball, species caught before", bonus: 30 },
  ];
}

export function snagChances(
  target: Target & { catchRate: number; baseHp: number },
  left: HpLeft,
  status: CaptureStatus,
) {
  const maxHp = typicalMaxHp(target.baseHp, target.battleLevel);
  const hp = hpLeft(maxHp, left);
  return snagBalls(target).map(({ name, bonus }) => ({
    name,
    chance: captureChance(target.catchRate, { ball: bonus, maxHp, hp, status }),
  }));
}

/** "6.2%"; never rounds a chance up to 100% or down to 0%. */
export function chanceText(chance: number): string {
  if (chance >= 1) return "100%";
  if (chance > 0.999) return ">99.9%";
  if (chance < 0.001) return "<0.1%";
  return `${(chance * 100).toFixed(1)}%`;
}
