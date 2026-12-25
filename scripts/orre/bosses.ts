/**
 * Which of the discs' trainers the app shows: the bosses, picked by hand, and
 * Mt. Battle. The discs only number their trainers; places, the story's order
 * and when you face which team are from Bulbapedia, whose teams were matched
 * with these numbers (see CLAUDE.md for the differences).
 */
import type { OrreGame, OrreSection } from "../../src/db/schema";
import type { OrreTrainer } from "./teams";

type Boss = {
  name: string;
  place: string;
  /** Its number in the disc's table, or one per team with when you face it. */
  teams: number | Record<string, number>;
  note?: string;
};

/** Colosseum's bosses come back until their Shadow Pokémon is caught. */
const untilSnagged = (first: number) => ({
  "Not snagged yet": first,
  "Once snagged": first + 1,
});

const COLOSSEUM_BOSSES: Partial<Record<OrreSection, Boss[]>> = {
  story: [
    { name: "Miror B.", place: "Miror’s Hideout", teams: 162 },
    { name: "Dakim", place: "Mt. Battle", teams: 211 },
    { name: "Venus", place: "The Under", teams: 326 },
    { name: "Ein", place: "Shadow Pokémon Lab", teams: 403 },
    {
      name: "Miror B.",
      place: "Realgam Tower, domes",
      teams: untilSnagged(163),
    },
    { name: "Dakim", place: "Realgam Tower, domes", teams: untilSnagged(212) },
    { name: "Venus", place: "Realgam Tower, domes", teams: untilSnagged(327) },
    { name: "Ein", place: "Realgam Tower, domes", teams: untilSnagged(404) },
    { name: "Gonzap", place: "Realgam Tower", teams: 425 },
    { name: "Nascour", place: "Tower Colosseum", teams: untilSnagged(437) },
    { name: "Evice", place: "Tower Colosseum", teams: untilSnagged(439) },
  ],
  after: [
    { name: "Gonzap", place: "Snagem Hideout", teams: untilSnagged(426) },
    { name: "Miror B.", place: "Deep Colosseum", teams: untilSnagged(165) },
    { name: "Dakim", place: "Deep Colosseum", teams: untilSnagged(214) },
    { name: "Venus", place: "Deep Colosseum", teams: untilSnagged(329) },
    { name: "Ein", place: "Deep Colosseum", teams: untilSnagged(406) },
    { name: "Agnol", place: "Deep Colosseum, last round", teams: 378 },
  ],
  other: [{ name: "Justy", place: "Phenac City, Pre Gym", teams: 34 }],
};

/** Numbers in DeckData_Story. */
const XD_BOSSES: Partial<Record<OrreSection, Boss[]>> = {
  story: [
    { name: "Lovrina", place: "Cipher Lab", teams: 61 },
    { name: "Miror B.", place: "Cave Poké Spot", teams: 72 },
    { name: "Exol", place: "ONBS", teams: 87 },
    { name: "Snattle", place: "Phenac Stadium", teams: 104 },
    {
      name: "Miror B.",
      place: "Outskirt Stand",
      teams: 134,
      note: "You can’t snag Nosepass here: the Snag Machine has been stolen.",
    },
    { name: "Gonzap", place: "Snagem Hideout", teams: 145 },
    { name: "Gorigan", place: "Cipher Key Lair", teams: 165 },
    { name: "Lovrina", place: "Citadark Isle", teams: 173 },
    { name: "Snattle", place: "Citadark Isle", teams: 191 },
    { name: "Ardos", place: "Citadark Isle", teams: 193 },
    { name: "Gorigan", place: "Citadark Isle", teams: 194 },
    { name: "Eldes", place: "Citadark Isle", teams: 196 },
    { name: "Greevil", place: "Citadark Isle, first battle", teams: 199 },
    {
      name: "Greevil",
      place: "Citadark Isle, final battle",
      teams: { "None snagged yet": 200, "All snagged": 201 },
      note: "Each Shadow Pokémon you’ve snagged makes way for one of the second team.",
    },
  ],
  after: [
    {
      name: "Miror B.",
      place: "Gateon Port",
      teams: 221,
      note: "Only here once you’ve snagged every other Shadow Pokémon.",
    },
  ],
  "poke-spots": [
    {
      name: "Miror B.",
      place: "At first",
      teams: { "Team 1": 2, "Team 2": 3 },
    },
    {
      name: "Miror B.",
      place: "After beating Gonzap",
      teams: { "Team 1": 4, "Team 2": 5 },
    },
    {
      name: "Miror B.",
      place: "After visiting Citadark Isle",
      teams: { "Team 1": 6, "Team 2": 7 },
    },
  ],
  other: [
    { name: "Justy", place: "Phenac City, Pre Gym", teams: 133 },
    { name: "Zook", place: "Cipher Key Lair", teams: 147 },
    { name: "Eagun", place: "Pokémon HQ Lab", teams: 222 },
  ],
};

const BOSSES = { colosseum: COLOSSEUM_BOSSES, xd: XD_BOSSES };

/** Mt. Battle's hundred trainers follow each other on both discs. */
const MT_BATTLE = {
  colosseum: { firstId: 218, deck: undefined },
  xd: { firstId: 1, deck: "Hundred" },
};

/** Names shown other than displayName() has them. */
const CLASS_SPELLING: Record<string, string> = {
  Pregymleader: "PreGymLeader",
  "Lady In Suit": "Lady in Suit",
};

/** The trainers to show of one game, with their teams. */
export function pickTeams(game: OrreGame, trainers: readonly OrreTrainer[]) {
  const find = (id: number, deck: string | undefined) => {
    const found = trainers.find((t) => t.id === id && t.deck === deck);
    if (!found?.trainerClass || !found.trainerName)
      throw new Error(`${game}: no named trainer ${deck ?? ""} ${id}`);
    return {
      game,
      trainerClass: CLASS_SPELLING[found.trainerClass] ?? found.trainerClass,
      trainerName: found.trainerName,
      team: found.team,
    };
  };

  const bosses = Object.entries(BOSSES[game]).flatMap(([section, list]) =>
    list.flatMap((boss, i) => {
      const teams =
        typeof boss.teams === "number"
          ? [[null, boss.teams] as const]
          : Object.entries(boss.teams);
      return teams.map(([variant, id]) => {
        const trainer = find(id, game === "xd" ? "Story" : undefined);
        if (trainer.trainerName !== boss.name)
          throw new Error(
            `${game}: trainer ${id} is ${trainer.trainerName}, not ${boss.name}`,
          );
        return {
          ...trainer,
          section: section as OrreSection,
          battle: i + 1,
          variant,
          place: boss.place,
          note: boss.note ?? null,
        };
      });
    }),
  );

  const { firstId, deck } = MT_BATTLE[game];
  const mtBattle = Array.from({ length: 100 }, (_, i) => ({
    ...find(firstId + i, deck),
    section: "mt-battle" as const,
    battle: i + 1,
    variant: null,
    place: null,
    note: null,
  }));
  return [...bosses, ...mtBattle];
}
