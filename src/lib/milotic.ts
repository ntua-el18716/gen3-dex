/**
 * Gen 3 Feebas → Milotic Beauty & Pokéblock guide math, following
 * Ruby/Sapphire/Emerald's Berry Blender and Pokéblock feeding rules:
 *
 * - Feebas evolves into Milotic on level-up once its Beauty reaches 170
 *   (`EVO_BEAUTY = 170` in pokeemerald).
 * - Each Pokéblock adds Beauty equal to its Dry level, modified by +10% for
 *   Dry-loving natures (+Sp. Atk) or −10% for Dry-hating natures (−Sp. Atk).
 * - Each Pokéblock also adds its Feel (derived from berry smoothness) to
 *   Sheen. Once Sheen reaches 255 the Pokémon refuses further Pokéblocks,
 *   though a final block can always be eaten while Sheen < 255.
 */

export const MILOTIC_BEAUTY_TARGET = 170;
export const MAX_POKEBLOCK_SHEEN = 255;

export type DryPreference = "likes" | "neutral" | "dislikes";

export type BlenderPresetId = "lilycove-85" | "lilycove-100" | "blend-master";

export type BlenderPreset = {
  id: BlenderPresetId;
  label: string;
  shortLabel: string;
  rpm: number;
  /** Extra level boost when blending with Emerald's Lilycove Blend Master. */
  masterLevelBonus: number;
  note: string;
};

export const BLENDER_PRESETS: readonly BlenderPreset[] = [
  {
    id: "lilycove-85",
    label: "Lilycove 3 NPCs (~85 RPM)",
    shortLabel: "85 RPM",
    rpm: 85,
    masterLevelBonus: 0,
    note: "Standard solo pace at the 4-seat Lilycove Contest Hall machine.",
  },
  {
    id: "lilycove-100",
    label: "Lilycove 3 NPCs (~100 RPM)",
    shortLabel: "100 RPM",
    rpm: 100,
    masterLevelBonus: 0,
    note: "Consistent circle hits at the 4-seat Lilycove machine.",
  },
  {
    id: "blend-master",
    label: "Emerald Blend Master (~120 RPM)",
    shortLabel: "Master",
    rpm: 120,
    masterLevelBonus: 18,
    note: "Emerald TV event in Lilycove — blends high-level Gold/Indigo blocks with low feel.",
  },
];

export type DryBerryInfo = {
  /** pret item constant matching `item.key` in gen3.db. */
  itemKey: string;
  name: string;
  tier: "best" | "pre-e4" | "budget";
  /** Gen 3 berry Dry flavor value. */
  dry: number;
  /** Gen 3 berry Smoothness value (determines Pokéblock Feel). */
  smoothness: number;
  /**
   * Effective base Dry contribution after 3-NPC Lilycove pairing (before RPM
   * scaling) and typical resulting Feel with Lilycove's 3 NPCs.
   */
  lilycoveBaseDry: number;
  lilycoveFeel: number;
  whereToGet: string;
  tip: string;
};

/**
 * Obtainable Hoenn Dry berries ranked by reliability for evolving Feebas in
 * Ruby, Sapphire, and Emerald.
 */
export const DRY_BERRIES: readonly DryBerryInfo[] = [
  {
    itemKey: "ITEM_PAMTRE_BERRY",
    name: "Pamtre Berry",
    tier: "best",
    dry: 40,
    smoothness: 70,
    lilycoveBaseDry: 28,
    lilycoveFeel: 32,
    whereToGet:
      'Berry Master’s wife on Route 123 — say "CHALLENGE CONTEST" (post-Elite Four).',
    tip: "Strongest Dry berry in Hoenn. Easily hits 170 Beauty in 5–6 blocks on any nature.",
  },
  {
    itemKey: "ITEM_CORNN_BERRY",
    name: "Cornn Berry",
    tier: "best",
    dry: 20,
    smoothness: 30,
    lilycoveBaseDry: 19,
    lilycoveFeel: 22,
    whereToGet: "Berry Master on Route 123 (random daily gift).",
    tip: "High Dry with low feel — evolves any nature cleanly in 7–9 blocks.",
  },
  {
    itemKey: "ITEM_WIKI_BERRY",
    name: "Wiki Berry",
    tier: "pre-e4",
    dry: 10,
    smoothness: 25,
    lilycoveBaseDry: 16,
    lilycoveFeel: 21,
    whereToGet:
      "Route 120 (gifted by the Berry Beauty when your Trainer ID ends in 1 or 6).",
    tip: "Pure Dry with no Sweet penalty — one of the safest pre-Elite Four berries.",
  },
  {
    itemKey: "ITEM_KELPSY_BERRY",
    name: "Kelpsy Berry",
    tier: "pre-e4",
    dry: 10,
    smoothness: 20,
    lilycoveBaseDry: 16,
    lilycoveFeel: 19,
    whereToGet: "Route 115 (north beach, requires Surf) & Berry Master.",
    tip: "Fan-favorite pre-E4 choice: very low feel (19) lets Feebas eat up to 14 blocks.",
  },
  {
    itemKey: "ITEM_HONDEW_BERRY",
    name: "Hondew Berry",
    tier: "pre-e4",
    dry: 10,
    smoothness: 20,
    lilycoveBaseDry: 16,
    lilycoveFeel: 19,
    whereToGet: "Route 119 (east bank above the Weather Institute).",
    tip: "Same low feel (19) as Kelpsy — easy to grab while fishing for Feebas on Route 119!",
  },
  {
    itemKey: "ITEM_BLUK_BERRY",
    name: "Bluk Berry",
    tier: "budget",
    dry: 10,
    smoothness: 20,
    lilycoveBaseDry: 11,
    lilycoveFeel: 19,
    whereToGet: "Routes 115, 118, 123, and Berry Master.",
    tip: "Very common, but tight on Neutral natures and fails on Dry-disliking natures without Blend Master.",
  },
  {
    itemKey: "ITEM_CHESTO_BERRY",
    name: "Chesto Berry",
    tier: "budget",
    dry: 10,
    smoothness: 25,
    lilycoveBaseDry: 10,
    lilycoveFeel: 21,
    whereToGet: "Routes 116, 121, and Berry Master.",
    tip: "Classic trap: higher feel fills Sheen too fast unless Feebas likes Dry or you use Blend Master.",
  },
];

export const DRY_LIKING_NATURES = ["Modest", "Mild", "Rash", "Quiet"] as const;
export const DRY_DISLIKING_NATURES = [
  "Adamant",
  "Impish",
  "Careful",
  "Jolly",
] as const;

/** Determines a Gen 3 nature's Dry (Beauty) flavor preference from its stat modifiers. */
export function natureDryPreference(nature: {
  increasedStat: string | null;
  decreasedStat: string | null;
}): DryPreference {
  if (nature.increasedStat === "spAttack") return "likes";
  if (nature.decreasedStat === "spAttack") return "dislikes";
  return "neutral";
}

/** Gen 3 Pokéblock Feel formula: `floor(sum(smoothnesses) / n) - n`. */
export function calcPokeblockFeel(smoothnesses: readonly number[]): number {
  if (smoothnesses.length === 0) return 0;
  const sum = smoothnesses.reduce((a, b) => a + b, 0);
  return Math.max(
    1,
    Math.floor(sum / smoothnesses.length) - smoothnesses.length,
  );
}

/** Gen 3 Berry Blender speed scaling: `round(baseDry * (1 + rpm / 333))`. */
export function calcPokeblockLevel(
  baseDry: number,
  rpm: number,
  masterLevelBonus = 0,
): number {
  const scaled = Math.round(baseDry * (1 + Math.max(0, rpm) / 333));
  return Math.max(1, Math.min(99, scaled + masterLevelBonus));
}

/** Beauty gained from eating a single Pokéblock of `blockLevel`. */
export function beautyPerBlock(
  blockLevel: number,
  preference: DryPreference,
): number {
  if (preference === "likes") return Math.round(blockLevel * 1.1);
  if (preference === "dislikes") return Math.round(blockLevel * 0.9);
  return blockLevel;
}

export type FeebasPlanResult = {
  berry: DryBerryInfo;
  preset: BlenderPreset;
  preference: DryPreference;
  /** Estimated Pokéblock Beauty level per block. */
  blockLevel: number;
  /** Beauty gained per block after Feebas's nature modifier. */
  gainPerBlock: number;
  /** Feel (Sheen cost) per block. */
  feelPerBlock: number;
  /** Maximum blocks Feebas can eat before hitting 255 Sheen. */
  maxBlocks: number;
  /** Blocks needed to reach ≥170 Beauty (null if unreachable before Sheen caps). */
  blocksToEvolve: number | null;
  /** Maximum Beauty reachable using only this berry setup (capped at 255). */
  maxBeauty: number;
  /** Sheen consumed after eating `blocksToEvolve` (or `maxBlocks` if it fails). */
  sheenUsed: number;
  evolves: boolean;
};

/**
 * Simulates feeding identical Pokéblocks from `berry` + `preset` to a Feebas
 * with `preference`, following Gen 3's exact Sheen < 255 feeding rule.
 */
export function simulateFeebasPlan(
  berry: DryBerryInfo,
  preset: BlenderPreset,
  preference: DryPreference,
): FeebasPlanResult {
  const blockLevel = calcPokeblockLevel(
    berry.lilycoveBaseDry,
    preset.rpm,
    preset.masterLevelBonus,
  );
  const gainPerBlock = beautyPerBlock(blockLevel, preference);
  const feelPerBlock = Math.max(
    1,
    preset.id === "blend-master"
      ? Math.max(15, berry.lilycoveFeel - 4)
      : berry.lilycoveFeel,
  );

  let beauty = 0;
  let sheen = 0;
  let eaten = 0;
  let blocksToEvolve: number | null = null;
  let sheenAtEvolve = 0;

  // In Gen 3, a Pokémon can always eat another Pokéblock while Sheen < 255.
  while (sheen < MAX_POKEBLOCK_SHEEN) {
    eaten += 1;
    beauty = Math.min(255, beauty + gainPerBlock);
    sheen = Math.min(MAX_POKEBLOCK_SHEEN, sheen + feelPerBlock);
    if (blocksToEvolve === null && beauty >= MILOTIC_BEAUTY_TARGET) {
      blocksToEvolve = eaten;
      sheenAtEvolve = sheen;
    }
  }

  return {
    berry,
    preset,
    preference,
    blockLevel,
    gainPerBlock,
    feelPerBlock,
    maxBlocks: eaten,
    blocksToEvolve,
    maxBeauty: beauty,
    sheenUsed: blocksToEvolve !== null ? sheenAtEvolve : sheen,
    evolves: blocksToEvolve !== null,
  };
}
