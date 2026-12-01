/**
 * Pret-verified facility guides for the Battle Pike, Battle Palace, and
 * Battle Pyramid, read directly from pokeemerald:
 * - Pike: `src/battle_pike.c`, `data/scripts/battle_pike.inc`,
 *   `data/maps/BattleFrontier_BattlePikeThreePathRoom/scripts.inc`
 * - Palace: `src/battle_script_commands.c`
 *   (`gBattlePalaceNatureToMoveGroupLikelihood`, `sBattlePalaceNatureToFlavorTextId`)
 * - Pyramid: `src/battle_pyramid.c`,
 *   `data/maps/BattleFrontier_BattlePyramidLobby/scripts.inc`
 */
import type { Stat } from "@/db/schema";

import { PYRAMID_ROUNDS, pyramidRound } from "./frontier";

// ---------------------------------------------------------------------------
// Battle Pike — Attendant hints (battle_pike.c)
// ---------------------------------------------------------------------------

export type PikeRoomTone = "safe" | "heal" | "battle" | "hazard";

export type PikeRoomOutcome = {
  /** Pret room constant (`PIKE_ROOM_*`). */
  room:
    | "PIKE_ROOM_SINGLE_BATTLE"
    | "PIKE_ROOM_HEAL_FULL"
    | "PIKE_ROOM_NPC"
    | "PIKE_ROOM_STATUS"
    | "PIKE_ROOM_HEAL_PART"
    | "PIKE_ROOM_WILD_MONS"
    | "PIKE_ROOM_HARD_BATTLE"
    | "PIKE_ROOM_DOUBLE_BATTLE"
    | "PIKE_ROOM_BRAIN";
  label: string;
  tone: PikeRoomTone;
  detail: string;
  /** Disabled automatically when your party is already at full HP, PP, and status. */
  disabledAtFullHealth?: boolean;
};

export type PikeHintEntry = {
  key: "people" | "whispering" | "nostalgia" | "pokemon" | "brain";
  /** Short name for the hint phrase. */
  title: string;
  /** Exact attendant line from BattleFrontier_BattlePikeThreePathRoom/scripts.inc. */
  quote: string;
  /** Possible rooms behind the hinted path. */
  rooms: PikeRoomOutcome[];
  /** Actionable advice derived from `GetNextRoomType` & `pike_nohealing`. */
  tip: string;
};

export const PIKE_HINTS: readonly PikeHintEntry[] = [
  {
    key: "whispering",
    title: "Whispering",
    quote: "I seem to have heard something… It may have been whispering…",
    rooms: [
      {
        room: "PIKE_ROOM_NPC",
        label: "Empty NPC room",
        tone: "safe",
        detail: "A spectator gives a random line — free room cleared.",
      },
      {
        room: "PIKE_ROOM_DOUBLE_BATTLE",
        label: "Double battle",
        tone: "battle",
        detail:
          "Two trainers send out 1 Pokémon each (skipped if only 1 of yours is conscious).",
      },
    ],
    tip: "Often the safest pick when healthy, and guaranteed to be a free NPC room if only 1 of your Pokémon is still standing.",
  },
  {
    key: "people",
    title: "Presence of people",
    quote: "Is it… A TRAINER? I sense the presence of people…",
    rooms: [
      {
        room: "PIKE_ROOM_HEAL_FULL",
        label: "Full heal",
        tone: "heal",
        detail:
          "Receptionist fully restores HP, PP, and status for all 3 Pokémon.",
        disabledAtFullHealth: true,
      },
      {
        room: "PIKE_ROOM_SINGLE_BATTLE",
        label: "Single battle",
        tone: "battle",
        detail: "Standard 3v3 trainer battle with no heal afterward.",
      },
    ],
    tip: "Great when your team needs healing. At full HP, PP, and status, healing rooms are disabled — so this path is 100% a Single battle.",
  },
  {
    key: "pokemon",
    title: "Aroma of Pokémon",
    quote: "It seems to have the distinct aroma of Pokémon wafting around it…",
    rooms: [
      {
        room: "PIKE_ROOM_WILD_MONS",
        label: "Wild Pokémon",
        tone: "safe",
        detail:
          "Tall grass encounter room — you can flee. A higher-level Keen Eye or Intimidate lead halves encounters.",
      },
      {
        room: "PIKE_ROOM_HARD_BATTLE",
        label: "Hard trainer + Full heal",
        tone: "battle",
        detail:
          "7th-battle-tier trainer; winning immediately heals your entire party to full.",
      },
    ],
    tip: "Very high value: either an escapable wild room or a tough fight that rewards a guaranteed full party heal.",
  },
  {
    key: "nostalgia",
    title: "Wave of nostalgia",
    quote: "For some odd reason, I felt a wave of nostalgia coming from it…",
    rooms: [
      {
        room: "PIKE_ROOM_STATUS",
        label: "Status room",
        tone: "hazard",
        detail:
          "Kirlia or Dusclops inflicts a random status on 1 Pokémon (rooms 1–4), 2 (rooms 5–9), or all 3 (rooms 10–14).",
      },
      {
        room: "PIKE_ROOM_HEAL_PART",
        label: "Partial heal",
        tone: "heal",
        detail: "Gentleman fully restores 1 or 2 Pokémon at random (50/50).",
        disabledAtFullHealth: true,
      },
    ],
    tip: "At full health this path is 100% a Status room — pick either of the other two doors instead, since neither unhinted door can be a Status room.",
  },
  {
    key: "brain",
    title: "Dreadful presence",
    quote: "From every path I sense a dreadful presence…",
    rooms: [
      {
        room: "PIKE_ROOM_BRAIN",
        label: "Pike Queen Lucy",
        tone: "battle",
        detail:
          "Lucy waits behind all 3 doors. Before the fight, one door randomly heals 2 Pokémon, one heals 1, and one heals 0.",
      },
    ],
    tip: "Every door leads to Lucy on room 28 (Silver) and room 140 (Gold), then every 56 rooms.",
  },
];

/** Exact status odds in `TryInflictRandomStatus` (`battle_pike.c`). */
export const PIKE_STATUS_ODDS = [
  { status: "Badly Poisoned", rate: 35, immune: "Poison, Steel, Immunity" },
  { status: "Freeze", rate: 25, immune: "Ice, Magma Armor" },
  { status: "Paralysis", rate: 20, immune: "Electric, Ground, Limber" },
  { status: "Sleep", rate: 10, immune: "Insomnia, Vital Spirit" },
  { status: "Burn", rate: 10, immune: "Fire, Water Veil" },
] as const;

// ---------------------------------------------------------------------------
// Battle Palace — Nature move-group preferences (battle_script_commands.c)
// ---------------------------------------------------------------------------

export type PalaceMoveOdds = {
  attack: number;
  defense: number;
  support: number;
};

export type PalaceLowHpShift = "attack" | "defense" | "support" | "steady";

export type PalaceNatureEntry = {
  /** Pret `NATURE_*` index (0–24). */
  id: number;
  name: string;
  increasedStat: Stat | null;
  decreasedStat: Stat | null;
  /** Odds when HP > 50% (`hp > floor(maxHP / 2)`). */
  normal: PalaceMoveOdds;
  /** Odds when HP ≤ 50% (`hp <= floor(maxHP / 2)`). */
  lowHp: PalaceMoveOdds;
  /** End-of-turn flavor text shift from `sBattlePalaceNatureToFlavorTextId`. */
  lowHpShift: PalaceLowHpShift;
};

function palaceNature(
  id: number,
  name: string,
  increasedStat: Stat | null,
  decreasedStat: Stat | null,
  atk: number,
  def: number,
  atkLow: number,
  defLow: number,
  lowHpShift: PalaceLowHpShift,
): PalaceNatureEntry {
  return {
    id,
    name,
    increasedStat,
    decreasedStat,
    normal: { attack: atk, defense: def, support: 100 - atk - def },
    lowHp: { attack: atkLow, defense: defLow, support: 100 - atkLow - defLow },
    lowHpShift,
  };
}

/**
 * All 25 Natures in `NATURE_*` order, matching
 * `gBattlePalaceNatureToMoveGroupLikelihood` in `battle_script_commands.c`.
 */
export const PALACE_NATURES: readonly PalaceNatureEntry[] = [
  palaceNature(0, "Hardy", null, null, 61, 7, 61, 7, "steady"),
  palaceNature(1, "Lonely", "attack", "defense", 20, 25, 84, 8, "attack"),
  palaceNature(2, "Brave", "attack", "speed", 70, 15, 32, 60, "defense"),
  palaceNature(3, "Adamant", "attack", "spAttack", 38, 31, 70, 15, "attack"),
  palaceNature(4, "Naughty", "attack", "spDefense", 20, 70, 70, 22, "attack"),
  palaceNature(5, "Bold", "defense", "attack", 30, 20, 32, 58, "defense"),
  palaceNature(6, "Docile", null, null, 56, 22, 56, 22, "steady"),
  palaceNature(7, "Relaxed", "defense", "speed", 25, 15, 75, 15, "attack"),
  palaceNature(8, "Impish", "defense", "spAttack", 69, 6, 28, 55, "defense"),
  palaceNature(9, "Lax", "defense", "spDefense", 35, 10, 29, 6, "support"),
  palaceNature(10, "Timid", "speed", "attack", 62, 10, 30, 20, "support"),
  palaceNature(11, "Hasty", "speed", "defense", 58, 37, 88, 6, "attack"),
  palaceNature(12, "Serious", null, null, 34, 11, 29, 11, "steady"),
  palaceNature(13, "Jolly", "speed", "spAttack", 35, 5, 35, 60, "defense"),
  palaceNature(14, "Naive", "speed", "spDefense", 56, 22, 56, 22, "steady"),
  palaceNature(15, "Modest", "spAttack", "attack", 35, 45, 34, 60, "defense"),
  palaceNature(16, "Mild", "spAttack", "defense", 44, 50, 34, 6, "support"),
  palaceNature(17, "Quiet", "spAttack", "speed", 56, 22, 56, 22, "steady"),
  palaceNature(18, "Bashful", null, null, 30, 58, 30, 58, "steady"),
  palaceNature(19, "Rash", "spAttack", "spDefense", 30, 13, 27, 6, "support"),
  palaceNature(20, "Calm", "spDefense", "attack", 40, 50, 25, 62, "defense"),
  palaceNature(21, "Gentle", "spDefense", "defense", 18, 70, 90, 5, "attack"),
  palaceNature(22, "Sassy", "spDefense", "speed", 88, 6, 22, 20, "support"),
  palaceNature(
    23,
    "Careful",
    "spDefense",
    "spAttack",
    42,
    50,
    42,
    5,
    "support",
  ),
  palaceNature(24, "Quirky", null, null, 56, 22, 56, 22, "steady"),
];

export const PALACE_MOVE_GROUP_NOTES = [
  {
    key: "attack" as const,
    label: "Attack",
    detail:
      "Most damaging moves (except Counter, Mirror Coat, Bide, and OHKO-style specials).",
  },
  {
    key: "defense" as const,
    label: "Defense",
    detail:
      "Self-targeting moves: stat boosts, healing, Protect/Substitute, screens, weather, and Baton Pass.",
  },
  {
    key: "support" as const,
    label: "Support",
    detail:
      "Foe-targeting non-damaging moves: status (Toxic, Thunder Wave), stat drops, Taunt, Encore, and Counter/Mirror Coat.",
  },
] as const;

export function palaceDominantGroup(
  odds: PalaceMoveOdds,
): "attack" | "defense" | "support" {
  if (odds.attack >= odds.defense && odds.attack >= odds.support) {
    return "attack";
  }
  if (odds.defense >= odds.support) return "defense";
  return "support";
}

// ---------------------------------------------------------------------------
// Battle Pyramid — 20 Round Themes & Floor Pickup Items (battle_pyramid.c)
// ---------------------------------------------------------------------------

export type PyramidRoundGuide = {
  /** 0-indexed round (0–19, matching `pyramidRound(floorsCleared)`). */
  round: number;
  title: string;
  summary: string;
  tip: string;
};

/**
 * Exact 20-round progression from `BattleFrontier_BattlePyramidLobby/scripts.inc`
 * (`GetBattlePyramidHint`) and `battle_pyramid_level_50_wild_mons.h`.
 */
export const PYRAMID_ROUND_GUIDES: readonly PyramidRoundGuide[] = [
  {
    round: 0,
    title: "Paralysis",
    summary: "Electric and Grass wild Pokémon with Thunder Wave & Stun Spore.",
    tip: "Stock Cheri/Lum Berries or lead a Ground-type or Limber user.",
  },
  {
    round: 1,
    title: "Poison",
    summary:
      "Toxic and Poison Powder users (Gulpin, Roselia, Crobat, Gengar…).",
    tip: "Steel/Poison leads ignore Toxic; watch out for Crobat's Mean Look.",
  },
  {
    round: 2,
    title: "Burn",
    summary: "Fire-types and Will-O-Wisp / Flame Wheel users.",
    tip: "Special attackers or Fire/Water Veil leads shrug off burn.",
  },
  {
    round: 3,
    title: "PP Waste",
    summary: "Pressure, Spite, and Grudge Pokémon built to drain move PP.",
    tip: "Flee wild fights quickly or bring high-PP moves and Ethers.",
  },
  {
    round: 4,
    title: "Levitate",
    summary: "Airborne Levitate Pokémon immune to Ground moves.",
    tip: "Don't rely on Earthquake; bring Ice, Dark, or Ghost coverage.",
  },
  {
    round: 5,
    title: "Trapping Abilities",
    summary: "Arena Trap, Shadow Tag, and Magnet Pull prevent fleeing.",
    tip: "Lead a Flying/Levitate Pokémon (or hold Fluffy Tail) to escape traps.",
  },
  {
    round: 6,
    title: "Ice",
    summary: "Ice-type wild Pokémon with freezing moves and Hail.",
    tip: "Fire, Fighting, or Steel leads clear wilds fast without risking freeze.",
  },
  {
    round: 7,
    title: "Explosion",
    summary: "Selfdestruct and Explosion users throughout the floors.",
    tip: "Lead a Ghost-type, Damp ability, or Protect to avoid surprise KOs.",
  },
  {
    round: 8,
    title: "Psychic",
    summary: "Psychic-type wild Pokémon with strong special attacks.",
    tip: "Dark or Steel leads wall most wild encounters safely.",
  },
  {
    round: 9,
    title: "Rock",
    summary: "Rock-type wild Pokémon with high physical defense.",
    tip: "Water, Grass, or Fighting special/STAB attacks sweep cleanly.",
  },
  {
    round: 10,
    title: "Fighting",
    summary: "Hard-hitting Fighting-type wild Pokémon.",
    tip: "Flying, Psychic, or Ghost leads control wild battles easily.",
  },
  {
    round: 11,
    title: "Weather",
    summary: "Rain Dance, Sunny Day, Sandstorm, and Hail abusers.",
    tip: "Watch for Swift Swim / Chlorophyll speed boosts when fleeing.",
  },
  {
    round: 12,
    title: "Bug",
    summary: "Bug-type wild Pokémon with varied coverage and status.",
    tip: "Fire, Flying, or Rock leads handle every wild species easily.",
  },
  {
    round: 13,
    title: "Dark",
    summary: "Dark-type wild Pokémon with Crunch, Pursuit, and disruption.",
    tip: "Fighting or Bug leads beat them cleanly; be wary of Pursuit.",
  },
  {
    round: 14,
    title: "Water",
    summary: "Water-type wild Pokémon across all 7 floors.",
    tip: "Electric or Grass leads keep wild fights short.",
  },
  {
    round: 15,
    title: "Ghost",
    summary: "Ghost-type wild Pokémon with Curse, Destiny Bond, and status.",
    tip: "Fast Dark or Ghost attackers; beware Destiny Bond and Mean Look.",
  },
  {
    round: 16,
    title: "Steel",
    summary: "Steel-type wild Pokémon with heavy-hitting moves.",
    tip: "Fire, Fighting, or Ground moves break through their high Defense.",
  },
  {
    round: 17,
    title: "Flying & Dragon",
    summary: "Powerful Flying and Dragon wild Pokémon.",
    tip: "Ice Beam sweeps nearly the entire wild pool.",
  },
  {
    round: 18,
    title: "Stone Evolutions",
    summary: "Stone-evolved Pokémon packing Fire, Water, and Electric moves.",
    tip: "Expect broad elemental coverage (Arcanine, Starmie, Jolteon, Exeggutor…).",
  },
  {
    round: 19,
    title: "Normal",
    summary:
      "Heavy-hitting Normal-types (Snorlax, Slaking, Tauros, Ursaring…).",
    tip: "Fighting or Ghost leads mitigate huge STAB Normal attacks.",
  },
];

export function pyramidRoundGuide(floorsCleared: number): PyramidRoundGuide {
  return PYRAMID_ROUND_GUIDES[pyramidRound(floorsCleared)]!;
}

/**
 * Exact 20×10 ground & Pickup item table from `sPickupItemsLvl50` and
 * `sPickupItemsLvlOpen` in `battle_pyramid.c` (identical in both level modes).
 */
export const PYRAMID_PICKUP_ITEMS: readonly (readonly string[])[] = [
  [
    "ITEM_HYPER_POTION",
    "ITEM_FLUFFY_TAIL",
    "ITEM_CHERI_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_BRIGHT_POWDER",
    "ITEM_SHELL_BELL",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_DIRE_HIT",
    "ITEM_PECHA_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_LEFTOVERS",
    "ITEM_CHOICE_BAND",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_ATTACK",
    "ITEM_RAWST_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_SCOPE_LENS",
    "ITEM_FOCUS_BAND",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_DEFEND",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_QUICK_CLAW",
    "ITEM_KINGS_ROCK",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_SPEED",
    "ITEM_CHESTO_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_BRIGHT_POWDER",
    "ITEM_SHELL_BELL",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_ACCURACY",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_LEFTOVERS",
    "ITEM_CHOICE_BAND",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_SPECIAL",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_SCOPE_LENS",
    "ITEM_FOCUS_BAND",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_GUARD_SPEC",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_QUICK_CLAW",
    "ITEM_KINGS_ROCK",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_FLUFFY_TAIL",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_BRIGHT_POWDER",
    "ITEM_SHELL_BELL",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_DIRE_HIT",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_LEFTOVERS",
    "ITEM_CHOICE_BAND",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_ATTACK",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_SCOPE_LENS",
    "ITEM_FOCUS_BAND",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_DEFEND",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_QUICK_CLAW",
    "ITEM_KINGS_ROCK",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_SPEED",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_BRIGHT_POWDER",
    "ITEM_SHELL_BELL",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_ACCURACY",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_LEFTOVERS",
    "ITEM_CHOICE_BAND",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_SPECIAL",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_SCOPE_LENS",
    "ITEM_FOCUS_BAND",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_GUARD_SPEC",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_QUICK_CLAW",
    "ITEM_KINGS_ROCK",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_FLUFFY_TAIL",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_BRIGHT_POWDER",
    "ITEM_SHELL_BELL",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_DIRE_HIT",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_LEFTOVERS",
    "ITEM_CHOICE_BAND",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_ATTACK",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LUM_BERRY",
    "ITEM_REVIVE",
    "ITEM_SCOPE_LENS",
    "ITEM_FOCUS_BAND",
    "ITEM_MAX_REVIVE",
    "ITEM_SACRED_ASH",
  ],
  [
    "ITEM_HYPER_POTION",
    "ITEM_X_DEFEND",
    "ITEM_LUM_BERRY",
    "ITEM_ETHER",
    "ITEM_LEPPA_BERRY",
    "ITEM_REVIVE",
    "ITEM_QUICK_CLAW",
    "ITEM_KINGS_ROCK",
    "ITEM_FULL_RESTORE",
    "ITEM_MAX_ELIXIR",
  ],
];

/**
 * Per-floor `[rate, slot]` entries derived from `sPickupItemSlots` +
 * `sPickupItemOffsets` in `battle_pyramid.c` (floors 1–7, indexed 0–6).
 */
export const PYRAMID_FLOOR_SLOTS: readonly (readonly (readonly [
  number,
  number,
])[])[] = [
  // Floor 1 (0): 31, 46, 61, 71, 81, 91, 94, 97, 100
  [
    [31, 0],
    [15, 1],
    [15, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [3, 6],
    [3, 7],
    [3, 8],
  ],
  // Floor 2 (1): 15, 46, 61, 71, 81, 91, 94, 97, 100
  [
    [15, 0],
    [31, 1],
    [15, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [3, 6],
    [3, 8],
    [3, 9],
  ],
  // Floor 3 (2): 15, 30, 61, 71, 81, 91, 94, 97, 100
  [
    [15, 0],
    [15, 1],
    [31, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [3, 6],
    [3, 7],
    [3, 8],
  ],
  // Floor 4 (3): 28, 43, 58, 68, 78, 88, 92, 96, 100
  [
    [28, 0],
    [15, 1],
    [15, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [4, 7],
    [4, 8],
    [4, 9],
  ],
  // Floor 5 (4): 15, 43, 58, 68, 78, 88, 92, 96, 100
  [
    [15, 0],
    [28, 1],
    [15, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [4, 6],
    [4, 7],
    [4, 9],
  ],
  // Floor 6 (5): 15, 30, 58, 68, 78, 88, 92, 96, 100
  [
    [15, 0],
    [15, 1],
    [28, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [4, 6],
    [4, 7],
    [4, 8],
  ],
  // Floor 7 (6): 28, 43, 58, 68, 78, 88, 92, 96, 100
  [
    [28, 0],
    [15, 1],
    [15, 2],
    [10, 3],
    [10, 4],
    [10, 5],
    [4, 6],
    [4, 8],
    [4, 9],
  ],
];

/**
 * Pickup ability drop rates inside the Battle Pyramid (`sPickupPercentages`
 * in `battle_pyramid.c`: `{30, 40, 50, 60, 70, 80, 85, 90, 95, 100}`).
 */
export const PYRAMID_ABILITY_RATES = [
  30, 10, 10, 10, 10, 10, 5, 5, 5, 5,
] as const;

export type PyramidPickupDrop = {
  itemKey: string;
  /** Combined percentage chance (1–100). */
  rate: number;
};

function aggregateDrops(
  entries: readonly (readonly [string, number])[],
): PyramidPickupDrop[] {
  const byKey = new Map<string, number>();
  for (const [key, rate] of entries) {
    byKey.set(key, (byKey.get(key) ?? 0) + rate);
  }
  return [...byKey.entries()].map(([itemKey, rate]) => ({ itemKey, rate }));
}

/**
 * Ground item-ball drops for a 0-indexed `round` (0–19) and 1-indexed `floor`
 * (1–7). Duplicate slots (e.g. double Lum Berry in odd rounds 7–19) are
 * combined into one row whose rate is the sum.
 */
export function pyramidFloorPickups(
  round: number,
  floor: number,
): PyramidPickupDrop[] {
  const r = ((round % PYRAMID_ROUNDS) + PYRAMID_ROUNDS) % PYRAMID_ROUNDS;
  const slots = PYRAMID_FLOOR_SLOTS[floor - 1];
  if (!slots) {
    throw new RangeError(`Pyramid floor must be 1–7, got ${floor}`);
  }
  const items = PYRAMID_PICKUP_ITEMS[r]!;
  return aggregateDrops(slots.map(([rate, slot]) => [items[slot]!, rate]));
}

/**
 * Pickup-ability drops inside the Pyramid for a 0-indexed `round` (0–19).
 * Note: in `GetBattlePyramidPickupItemId`, rounds past 20 clamp to round 19
 * rather than wrapping.
 */
export function pyramidAbilityPickups(round: number): PyramidPickupDrop[] {
  const r = Math.min(Math.max(0, round), PYRAMID_ROUNDS - 1);
  const items = PYRAMID_PICKUP_ITEMS[r]!;
  return aggregateDrops(
    PYRAMID_ABILITY_RATES.map((rate, slot) => [items[slot]!, rate]),
  );
}
