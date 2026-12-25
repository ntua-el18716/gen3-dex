/** Grouping and words for the bosses and Mt. Battle page. */
import { ORRE_SECTIONS, type OrreGame, type OrreSection } from "@/db/schema";

export type BossSection = Exclude<OrreSection, "mt-battle">;

export const SECTION_TITLES: Record<BossSection, string> = {
  story: "The story",
  after: "After the story",
  "poke-spots": "At the Poké Spots",
  other: "Other trainers",
};

/** What to know about a section, or undefined. */
export const SECTION_NOTES: Partial<Record<BossSection, string>> = {
  "poke-spots":
    "Miror B. turns up while you’re missing a Shadow Pokémon, and has it with him beside one of these teams.",
};

type Listed = { section: OrreSection; battle: number };

/** Teams of the same battle together, in the order they come in. */
function byBattle<T extends Listed>(teams: readonly T[]): T[][] {
  const battles = new Map<number, T[]>();
  for (const t of teams) {
    const battle = battles.get(t.battle);
    if (battle) battle.push(t);
    else battles.set(t.battle, [t]);
  }
  return [...battles.values()];
}

/** The bosses by section, each battle with all its teams. */
export function bossSections<T extends Listed>(teams: readonly T[]) {
  return ORRE_SECTIONS.filter((s) => s !== "mt-battle")
    .map((section) => ({
      section,
      battles: byBattle(teams.filter((t) => t.section === section)),
    }))
    .filter((s) => s.battles.length > 0);
}

export const MT_BATTLE_AREAS = Array.from({ length: 10 }, (_, i) => i + 1);

/** The ten battles of one of Mt. Battle's areas (1-10). */
export function mtBattleArea<T extends Listed>(
  teams: readonly T[],
  area: number,
): T[] {
  return teams.filter(
    (t) => t.section === "mt-battle" && Math.ceil(t.battle / 10) === area,
  );
}

/** Where the page's facts come from. */
export function teamsSource(game: OrreGame, name: string): string {
  const byHand =
    game === "xd"
      ? "Places, trainer classes and the order"
      : "Places and the order";
  return `Teams from the US version of ${name}; other versions may differ. ${byHand} are from Bulbapedia.`;
}
