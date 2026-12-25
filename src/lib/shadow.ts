/** Words and rules for the Shadow Pokémon pages. */
import type { OrreGame } from "@/db/schema";

export const ORRE_GAME_NAMES: Record<OrreGame, string> = {
  colosseum: "Pokémon Colosseum",
  xd: "Pokémon XD",
};

type Battle = {
  battle: number;
  item: string | null;
  moves: { name: string }[];
};

/**
 * What's different in later battles compared with the first, e.g.
 * "Battle 3: knows Hydro Pump instead of Surf". Empty when nothing changes.
 */
export function battleChanges(battles: readonly Battle[]): string[] {
  const [first, ...later] = battles;
  if (!first) return [];
  return later.flatMap((b) => {
    const parts = b.moves.flatMap((m, i) => {
      const before = first.moves[i]?.name;
      return before === m.name
        ? []
        : [before ? `knows ${m.name} instead of ${before}` : `knows ${m.name}`];
    });
    if (b.item !== first.item)
      parts.push(b.item ? `holds ${b.item}` : "holds nothing");
    return parts.length > 0 ? [`Battle ${b.battle}: ${parts.join(", ")}`] : [];
  });
}

/** Whether a Shadow Pokémon is easier or harder to catch than usual. */
export function catchRateNote(rate: number, usual: number): string {
  if (rate === usual) return "Same as usual";
  return `${rate > usual ? "Easier" : "Harder"} than usual (${usual})`;
}

/**
 * Colosseum's first Makuhita is the tutorial: the ball never fails (reported
 * by Dragonfly Cave).
 */
export function alwaysCaught(shadow: {
  game: OrreGame;
  name: string;
}): boolean {
  return shadow.game === "colosseum" && shadow.name === "Makuhita";
}

/** Its level in battle, next to the level it has once caught. */
export function battleLevelText(battleLevel: number, level: number): string {
  if (battleLevel === level) return `Lv ${level}, the same once caught`;
  return `Lv ${battleLevel}, then Lv ${level} once caught`;
}

/**
 * Which moves its Shadow moves stand in for. A single one is named here;
 * the page lists several above this line, and the usual moves below it.
 */
export function shadowMovesNote(
  shadowMoves: readonly string[],
  moves: readonly { name: string }[],
): string {
  if (shadowMoves.length === 1)
    return `Until it’s purified, ${shadowMoves[0]} takes the place of ${moves[0]?.name}.`;
  const which =
    shadowMoves.length >= moves.length
      ? "all its usual moves"
      : `its first ${shadowMoves.length === 2 ? "two" : "three"} usual moves`;
  return `Until it’s purified, these take the place of ${which}.`;
}

/**
 * Where else to get it after the first battle, or null when that's the only
 * one. Some trainers come back in a place that isn't on our list.
 */
export function laterBattles(
  places: readonly string[],
  battles: readonly { trainerName: string }[],
): string | null {
  if (places.length > 1) return places.slice(1).join(", ");
  const later = battles.length - 1;
  if (later < 1) return null;
  return `${battles[0]?.trainerName} has it in ${later} later ${later === 1 ? "battle" : "battles"}`;
}

type Listed = {
  name: string;
  trainerClass: string;
  trainerName: string;
  places: string[];
};

/** Whether a search finds it by Pokémon, trainer or any of its places. */
export function matchesShadow(shadow: Listed, query: string): boolean {
  const q = query.trim().toLowerCase();
  return [
    shadow.name,
    `${shadow.trainerClass} ${shadow.trainerName}`,
    ...shadow.places,
  ].some((text) => text.toLowerCase().includes(q));
}

/** Sections by the first place, in the order the places first come up. */
export function groupByFirstPlace<T extends Listed>(shadows: readonly T[]) {
  const sections = new Map<string, T[]>();
  for (const s of shadows) {
    // "Phenac City (Mayor's house)" belongs with the rest of Phenac City.
    const title = (s.places[0] ?? "").replace(/ \(.*\)$/, "");
    const section = sections.get(title);
    if (section) section.push(s);
    else sections.set(title, [s]);
  }
  return [...sections].map(([title, data]) => ({ title, data }));
}
