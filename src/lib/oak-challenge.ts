import type { EncounterMethod, Game } from "@/db/schema";

export type OakStarterChoice = "grass" | "fire" | "water";
export type OakFossilChoice = "first" | "second";
export type OakDojoChoice = "hitmonlee" | "hitmonchan";
export type OakEeveeChoice = "vaporeon" | "jolteon" | "flareon";
export type OakLatiChoice = "latias" | "latios";

/** Branching single-cartridge choices that affect which Pokémon appear in a POC run. */
export type OakChoices = {
  starter: OakStarterChoice;
  fossil: OakFossilChoice;
  dojo: OakDojoChoice;
  eevee: OakEeveeChoice;
  latis: OakLatiChoice;
};

export const DEFAULT_OAK_CHOICES: OakChoices = {
  starter: "water",
  fossil: "first",
  dojo: "hitmonlee",
  eevee: "vaporeon",
  latis: "latios",
};

export const ITEM_SUN_STONE = 93;
export const ITEM_MOON_STONE = 94;
export const ITEM_FIRE_STONE = 95;
export const ITEM_THUNDER_STONE = 96;
export const ITEM_WATER_STONE = 97;
export const ITEM_LEAF_STONE = 98;

export type OakMissable = {
  pokemonId: number;
  note: string;
};

export type OakSectionDef = {
  id: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  /** Locations whose grass/cave-floor encounter tables become reachable here. */
  grassLocations?: readonly string[];
  /** Locations whose water (rods / surf) becomes reachable once the method unlocks. */
  waterLocations?: readonly string[];
  /** Locations whose Rock Smash rocks become reachable once Rock Smash unlocks. */
  rockSmashLocations?: readonly string[];
  /** Global encounter methods newly unlocked in this section. */
  unlockedMethods?: readonly EncounterMethod[];
  /** Location-specific method unlocks (e.g. Dive underwater maps, Feebas spots). */
  extraEncounters?: readonly {
    key: string;
    methods: readonly EncounterMethod[];
  }[];
  /** Locations whose non-event static encounters / gifts / trades / prizes unlock here. */
  staticLocations?: readonly string[];
  /** Unlocks post-E4 roaming legendaries for the active game. */
  roamingUnlocked?: boolean;
  /** Emerald Post-Game: Desert Underpass unlocks the second Hoenn fossil. */
  secondFossilUnlocked?: boolean;
  /** Evolution stone item IDs newly obtainable in this section. */
  stonesUnlocked?: readonly number[];
  /** Unlocks Day Care breeding (baby pre-evolutions, extra Eevee/Hitmon lines). */
  unlocksBreeding?: boolean;
  /** Hoenn Mt. Pyre Sea Incense (required to breed Azurill). */
  unlocksSeaIncense?: boolean;
  /** Hoenn Mt. Pyre Lax Incense (required to breed Wynaut). */
  unlocksLaxIncense?: boolean;
  /** Hoenn Lilycove Pokéblock Case (required for Feebas → Milotic). */
  unlocksBeauty?: boolean;
  /** FRLG Post-Game National Dex (lifts the #151 evolution cap). */
  unlocksNationalDex?: boolean;
  /** Optional Pickup Rare Candy reminder for this section. */
  pickupTip?: string;
  /** Key unlocks & routing reminders for this section. */
  tips: readonly string[];
  /** One-time or permanently missable Pokémon callouts in this section. */
  missables?: readonly OakMissable[];
};

export function starterPokemonId(game: Game, choice: OakStarterChoice): number {
  const isKanto = game === "firered" || game === "leafgreen";
  if (isKanto) {
    return choice === "grass" ? 1 : choice === "fire" ? 4 : 7;
  }
  return choice === "grass" ? 252 : choice === "fire" ? 255 : 258;
}

export function fossilPokemonId(game: Game, choice: OakFossilChoice): number {
  const isKanto = game === "firered" || game === "leafgreen";
  if (isKanto) {
    return choice === "first" ? 138 : 140; // Omanyte / Kabuto
  }
  return choice === "first" ? 345 : 347; // Lileep / Anorith
}

export function otherFossilPokemonId(
  game: Game,
  choice: OakFossilChoice,
): number {
  return fossilPokemonId(game, choice === "first" ? "second" : "first");
}

export function dojoPokemonId(choice: OakDojoChoice): number {
  return choice === "hitmonlee" ? 106 : 107;
}

export function eeveeEvolutionId(choice: OakEeveeChoice): number {
  return choice === "vaporeon" ? 134 : choice === "jolteon" ? 135 : 136;
}

export function frlgRoamerId(starter: OakStarterChoice): number {
  // Bulbasaur -> Entei (244), Charmander -> Suicune (245), Squirtle -> Raikou (243)
  return starter === "grass" ? 244 : starter === "fire" ? 245 : 243;
}

export function emeraldLatiId(choice: OakLatiChoice): number {
  return choice === "latias" ? 380 : 381;
}

export function starterOptions(
  game: Game,
): { value: OakStarterChoice; id: number; label: string }[] {
  const isKanto = game === "firered" || game === "leafgreen";
  if (isKanto) {
    return [
      { value: "grass", id: 1, label: "Bulbasaur" },
      { value: "fire", id: 4, label: "Charmander" },
      { value: "water", id: 7, label: "Squirtle" },
    ];
  }
  return [
    { value: "grass", id: 252, label: "Treecko" },
    { value: "fire", id: 255, label: "Torchic" },
    { value: "water", id: 258, label: "Mudkip" },
  ];
}

export function fossilOptions(
  game: Game,
): { value: OakFossilChoice; id: number; label: string }[] {
  const isKanto = game === "firered" || game === "leafgreen";
  if (isKanto) {
    return [
      { value: "first", id: 138, label: "Helix (Omanyte)" },
      { value: "second", id: 140, label: "Dome (Kabuto)" },
    ];
  }
  return [
    { value: "first", id: 345, label: "Root (Lileep)" },
    { value: "second", id: 347, label: "Claw (Anorith)" },
  ];
}

// ---------------------------------------------------------------------------
// Hoenn Progression (Ruby, Sapphire, Emerald)
// ---------------------------------------------------------------------------

function buildHoennSections(
  game: "ruby" | "sapphire" | "emerald",
): readonly OakSectionDef[] {
  const isEmerald = game === "emerald";
  const isRuby = game === "ruby";

  return [
    {
      id: "pre-badge-1",
      shortLabel: "0 Badges",
      title: "Pre-Badge 1 · Before Roxanne",
      subtitle: "Routes 101–104, Petalburg Woods, Route 116 & Rusturf Tunnel",
      unlockedMethods: ["grass"],
      grassLocations: [
        "MAP_ROUTE101",
        "MAP_ROUTE102",
        "MAP_ROUTE103",
        "MAP_ROUTE104",
        "MAP_PETALBURG_WOODS",
        "MAP_ROUTE116",
        "MAP_RUSTURF_TUNNEL",
      ],
      waterLocations: [
        "MAP_PETALBURG_CITY",
        "MAP_ROUTE102",
        "MAP_ROUTE103",
        "MAP_ROUTE104",
      ],
      staticLocations: ["MAP_ROUTE101", "MAP_RUSTBORO_CITY_HOUSE1"],
      pickupTip: isEmerald
        ? "Raise a Pickup Zigzagoon squad to Lv. 21+ for 4% Rare Candies (Lv. 41+ for 10%)."
        : "Fill spare party slots with Pickup Zigzagoon — in Ruby/Sapphire they find Rare Candies (10%) at any level!",
      tips: [
        "Keep an empty party slot and a regular Poké Ball when Nincada hits Lv. 20 so you get both Ninjask and Shedinja.",
        isEmerald
          ? "Trade a spare Ralts in Rustboro City for Seedot (Nuzleaf waits for Leaf Stone after Badge 5)."
          : "Trade a spare Slakoth in Rustboro City for Makuhita and evolve it into Hariyama now.",
        "Evolve Wurmple into both Silcoon/Beautifly and Cascoon/Dustox (decided by personality value).",
      ],
    },
    {
      id: "pre-badge-2",
      shortLabel: "1 Badge",
      title: "Pre-Badge 2 · Before Wattson",
      subtitle:
        "Dewford, Granite Cave, Old Rod, Slateport, Mauville & Route 117",
      unlockedMethods: ["old-rod"],
      grassLocations: [
        "MAP_GRANITE_CAVE_1F",
        "MAP_GRANITE_CAVE_B1F",
        "MAP_GRANITE_CAVE_B2F",
        "MAP_GRANITE_CAVE_STEVENS_ROOM",
        "MAP_ROUTE110",
        "MAP_ROUTE117",
        "MAP_ROUTE118",
      ],
      waterLocations: [
        "MAP_DEWFORD_TOWN",
        "MAP_ROUTE106",
        "MAP_ROUTE107",
        "MAP_ROUTE108",
        "MAP_ROUTE109",
        "MAP_SLATEPORT_CITY",
        "MAP_ROUTE110",
        "MAP_ROUTE117",
        "MAP_ROUTE118",
      ],
      unlocksBreeding: true,
      tips: [
        "Skip Brawly for now: deliver Steven's Letter in Granite Cave so Mr. Briney sails you straight to Slateport.",
        "Grab the Old Rod in Dewford and the Mach Bike in Mauville to reach Granite Cave B1F/B2F (Aron & Sableye/Mawile).",
        "Route 117 opens the Pokémon Day Care, and beating Wattson next unlocks Rock Smash.",
      ],
    },
    {
      id: "pre-badge-3",
      shortLabel: "2 Badges",
      title: "Pre-Badge 3 · Before Flannery",
      subtitle:
        "Rock Smash, Fiery Path, Routes 112–114, Meteor Falls & Lavaridge",
      unlockedMethods: ["rock-smash"],
      grassLocations: [
        "MAP_FIERY_PATH",
        "MAP_ROUTE112",
        "MAP_ROUTE113",
        "MAP_ROUTE114",
        "MAP_METEOR_FALLS_1F_1R",
        "MAP_JAGGED_PASS",
      ],
      waterLocations: [
        "MAP_ROUTE111",
        "MAP_ROUTE114",
        "MAP_METEOR_FALLS_1F_1R",
      ],
      rockSmashLocations: [
        "MAP_GRANITE_CAVE_B2F",
        "MAP_ROUTE111",
        "MAP_ROUTE114",
      ],
      staticLocations: ["MAP_LAVARIDGE_TOWN"],
      stonesUnlocked:
        isRuby || isEmerald
          ? [ITEM_MOON_STONE, ITEM_SUN_STONE]
          : [ITEM_MOON_STONE],
      tips: [
        "Use Rock Smash in Granite Cave B2F for Nosepass (30%).",
        "Pick up the Moon Stone in Meteor Falls 1F to evolve Skitty into Delcatty.",
        isRuby || isEmerald
          ? "Wild Solrock in Meteor Falls have a 5% chance to hold a Sun Stone — Thief/Covet one now to evolve Gloom into Bellossom early."
          : "Collect the Wynaut Egg from the old lady by Lavaridge Town's hot springs and evolve it into Wobbuffet.",
        ...(isRuby || isEmerald
          ? [
              "Collect the Wynaut Egg in Lavaridge Town and evolve it into Wobbuffet.",
            ]
          : []),
      ],
    },
    {
      id: "pre-badge-5",
      shortLabel: "3–4 Badges",
      title: "Pre-Badge 5 · Desert, Fossil & Norman",
      subtitle: "Route 111 Desert, Mirage Tower Fossil & Fiery Path Fire Stone",
      grassLocations: isEmerald
        ? [
            "MAP_ROUTE111",
            "MAP_MIRAGE_TOWER_1F",
            "MAP_MIRAGE_TOWER_2F",
            "MAP_MIRAGE_TOWER_3F",
            "MAP_MIRAGE_TOWER_4F",
          ]
        : ["MAP_ROUTE111"],
      staticLocations: ["MAP_RUSTBORO_CITY_DEVON_CORP_2F"],
      stonesUnlocked: [ITEM_FIRE_STONE],
      tips: [
        "Flannery unlocks Go-Goggles (Route 111 Desert) and Strength (Fire Stone inside Fiery Path).",
        isEmerald
          ? "Choose Root or Claw Fossil in Mirage Tower (you can claim the other in Desert Underpass after the Elite Four)."
          : "Choose Root Fossil (Lileep) or Claw Fossil (Anorith) in the Desert — the other is unavailable on one cartridge.",
        "Defeat Brawly for Badge 4 (Flash unlocks no new Pokémon), then challenge Norman for Badge 5 and Surf.",
      ],
    },
    {
      id: "pre-badge-7",
      shortLabel: "5–6 Badges",
      title: "Pre-Badge 7 · Surf, Safari Zone & East Hoenn",
      subtitle:
        "Good/Super Rods, Routes 115–134, Safari Zone, Mt. Pyre & Shoal Cave",
      unlockedMethods: ["surf", "good-rod", "super-rod"],
      grassLocations: [
        "MAP_ROUTE115",
        "MAP_ROUTE119",
        "MAP_ROUTE120",
        "MAP_ROUTE121",
        "MAP_ROUTE123",
        "MAP_MT_PYRE_1F",
        "MAP_MT_PYRE_2F",
        "MAP_MT_PYRE_3F",
        "MAP_MT_PYRE_4F",
        "MAP_MT_PYRE_5F",
        "MAP_MT_PYRE_6F",
        "MAP_MT_PYRE_EXTERIOR",
        "MAP_MT_PYRE_SUMMIT",
        "MAP_NEW_MAUVILLE_ENTRANCE",
        "MAP_NEW_MAUVILLE_INSIDE",
        "MAP_SAFARI_ZONE_NORTHWEST",
        "MAP_SAFARI_ZONE_NORTHEAST",
        "MAP_SAFARI_ZONE_SOUTHWEST",
        "MAP_SAFARI_ZONE_SOUTHEAST",
        "MAP_SHOAL_CAVE_LOW_TIDE_ENTRANCE_ROOM",
        "MAP_SHOAL_CAVE_LOW_TIDE_INNER_ROOM",
        "MAP_SHOAL_CAVE_LOW_TIDE_LOWER_ROOM",
        "MAP_SHOAL_CAVE_LOW_TIDE_STAIRS_ROOM",
        "MAP_SHOAL_CAVE_LOW_TIDE_ICE_ROOM",
        ...(isEmerald
          ? [
              "MAP_MAGMA_HIDEOUT_1F",
              "MAP_MAGMA_HIDEOUT_2F_1R",
              "MAP_MAGMA_HIDEOUT_2F_2R",
              "MAP_MAGMA_HIDEOUT_2F_3R",
              "MAP_MAGMA_HIDEOUT_3F_1R",
              "MAP_MAGMA_HIDEOUT_3F_2R",
              "MAP_MAGMA_HIDEOUT_3F_3R",
              "MAP_MAGMA_HIDEOUT_4F",
            ]
          : []),
      ],
      waterLocations: [
        "MAP_ROUTE105",
        "MAP_ROUTE115",
        "MAP_ROUTE119",
        "MAP_ROUTE120",
        "MAP_ROUTE121",
        "MAP_ROUTE122",
        "MAP_ROUTE123",
        "MAP_ROUTE124",
        "MAP_ROUTE125",
        "MAP_ROUTE126",
        "MAP_ROUTE127",
        "MAP_ROUTE128",
        "MAP_ROUTE129",
        "MAP_ROUTE130",
        "MAP_ROUTE131",
        "MAP_ROUTE132",
        "MAP_ROUTE133",
        "MAP_ROUTE134",
        "MAP_LILYCOVE_CITY",
        "MAP_MOSSDEEP_CITY",
        "MAP_PACIFIDLOG_TOWN",
        "MAP_ABANDONED_SHIP_ROOMS_B1F",
        "MAP_ABANDONED_SHIP_HIDDEN_FLOOR_CORRIDORS",
        "MAP_SAFARI_ZONE_NORTHWEST",
        "MAP_SAFARI_ZONE_SOUTHWEST",
        ...(isEmerald ? ["MAP_SAFARI_ZONE_SOUTHEAST"] : []),
        "MAP_SHOAL_CAVE_LOW_TIDE_ENTRANCE_ROOM",
        "MAP_SHOAL_CAVE_LOW_TIDE_INNER_ROOM",
      ],
      rockSmashLocations: ["MAP_SAFARI_ZONE_NORTHEAST"],
      extraEncounters: [{ key: "MAP_ROUTE119", methods: ["feebas-spots"] }],
      staticLocations: [
        "MAP_ROUTE119_WEATHER_INSTITUTE_2F",
        "MAP_ROUTE119",
        "MAP_ROUTE120",
        "MAP_NEW_MAUVILLE_INSIDE",
        "MAP_FORTREE_CITY_HOUSE1",
        "MAP_PACIFIDLOG_TOWN_HOUSE3",
        ...(isRuby ? ["MAP_MAGMA_HIDEOUT_B1F"] : ["MAP_AQUA_HIDEOUT_B1F"]),
      ],
      stonesUnlocked: [ITEM_LEAF_STONE, ITEM_THUNDER_STONE, ITEM_SUN_STONE],
      unlocksSeaIncense: true,
      unlocksLaxIncense: true,
      unlocksBeauty: true,
      tips: [
        "Surf unlocks Good Rod (Route 118 east), Super Rod (Mossdeep), Leaf Stone (Route 119), Thunder Stone (New Mauville), and Sun Stone (Mossdeep Space Center).",
        "Grab Sea Incense in Mt. Pyre to breed Azurill, and breed Pikachu (Safari Zone) & Jigglypuff (Route 115 north) for Pichu & Igglybuff.",
        "Fish for Feebas on Route 119's 6 tiles and evolve it into Milotic using the Lilycove Pokéblock Case (see Reference → Tools → Milotic).",
        "Visit Shoal Cave during Low Tide (3:00–8:59 AM/PM) to reach the Ice Room for Snorunt.",
      ],
      missables: [
        {
          pokemonId: 101,
          note: "Aqua/Magma Hideout Electrode vanish permanently once the hideout closes (though Voltorb in New Mauville still evolves into it).",
        },
      ],
    },
    {
      id: "pre-badge-8",
      shortLabel: "7 Badges",
      title: isEmerald
        ? "Pre-Badge 8 · Dive, Regis & Rayquaza"
        : "Pre-Badge 8 · Dive, Regis & Box Legendary",
      subtitle: isEmerald
        ? "Underwater, Water Stone, Regi Trio, Sootopolis & Sky Pillar"
        : "Underwater, Water Stone, Regi Trio & Cave of Origin",
      grassLocations: [
        "MAP_CAVE_OF_ORIGIN_ENTRANCE",
        "MAP_CAVE_OF_ORIGIN_1F",
        ...(isEmerald
          ? ["MAP_SKY_PILLAR_1F", "MAP_SKY_PILLAR_3F", "MAP_SKY_PILLAR_5F"]
          : [
              "MAP_CAVE_OF_ORIGIN_B1F",
              "MAP_CAVE_OF_ORIGIN_B2F",
              "MAP_CAVE_OF_ORIGIN_B3F",
            ]),
        "MAP_SEAFLOOR_CAVERN_ROOM1",
        "MAP_SEAFLOOR_CAVERN_ROOM2",
        "MAP_SEAFLOOR_CAVERN_ROOM3",
        "MAP_SEAFLOOR_CAVERN_ROOM4",
        "MAP_SEAFLOOR_CAVERN_ROOM5",
        "MAP_SEAFLOOR_CAVERN_ROOM6",
        "MAP_SEAFLOOR_CAVERN_ROOM7",
        "MAP_SEAFLOOR_CAVERN_ROOM8",
      ],
      waterLocations: [
        "MAP_SOOTOPOLIS_CITY",
        "MAP_SEAFLOOR_CAVERN_ENTRANCE",
        "MAP_SEAFLOOR_CAVERN_ROOM6",
        "MAP_SEAFLOOR_CAVERN_ROOM7",
      ],
      extraEncounters: isEmerald
        ? [
            { key: "MAP_UNDERWATER_ROUTE124", methods: ["surf"] },
            { key: "MAP_UNDERWATER_ROUTE126", methods: ["surf"] },
          ]
        : [
            { key: "MAP_UNDERWATER1", methods: ["surf"] },
            { key: "MAP_UNDERWATER2", methods: ["surf"] },
          ],
      staticLocations: [
        "MAP_DESERT_RUINS",
        "MAP_ISLAND_CAVE",
        "MAP_ANCIENT_TOMB",
        ...(isEmerald ? ["MAP_SKY_PILLAR_TOP"] : ["MAP_CAVE_OF_ORIGIN_B4F"]),
      ],
      stonesUnlocked: [ITEM_WATER_STONE],
      tips: [
        "Dive unlocks Underwater encounters (Clamperl, Chinchou, Relicanth) and Water Stone in Abandoned Ship (or via Blue Shard on Route 124).",
        "Bring Relicanth + Wailord + Dig to Sealed Chamber on Route 134 to unlock Regirock, Regice, and Registeel.",
        isEmerald
          ? "After awakening Rayquaza to stop the Sootopolis crisis, you can return to Sky Pillar with the Mach Bike and catch Lv. 70 Rayquaza before Badge 8!"
          : `Catch ${isRuby ? "Groudon" : "Kyogre"} in Cave of Origin before challenging Wallace.`,
      ],
      missables: [
        {
          pokemonId: isEmerald ? 384 : isRuby ? 383 : 382,
          note: "Save before battling — knocking it out permanently prevents catching it.",
        },
      ],
    },
    {
      id: "pre-e4",
      shortLabel: "8 Badges",
      title: "Pre-Elite Four · Waterfall & Victory Road",
      subtitle: "Meteor Falls back rooms (Bagon) & Victory Road",
      grassLocations: [
        "MAP_METEOR_FALLS_1F_2R",
        "MAP_METEOR_FALLS_B1F_1R",
        "MAP_METEOR_FALLS_B1F_2R",
        "MAP_VICTORY_ROAD_1F",
        "MAP_VICTORY_ROAD_B1F",
        "MAP_VICTORY_ROAD_B2F",
      ],
      waterLocations: [
        "MAP_METEOR_FALLS_1F_2R",
        "MAP_METEOR_FALLS_B1F_1R",
        "MAP_METEOR_FALLS_B1F_2R",
        "MAP_EVER_GRANDE_CITY",
        "MAP_VICTORY_ROAD_B2F",
      ],
      rockSmashLocations: ["MAP_VICTORY_ROAD_B1F"],
      tips: [
        "Climb the Waterfall in Meteor Falls and reach the small B1F 2R room for Bagon (25%) — evolve it all the way to Salamence (Lv. 50).",
        "Double-check every earlier section before entering the Pokémon League.",
      ],
    },
    {
      id: "post-game",
      shortLabel: "Post-Game",
      title: "Post-Game · Champion",
      subtitle: isEmerald
        ? "Beldum, Lati, Groudon/Kyogre, Desert Underpass, Safari Expansion & Frontier"
        : "Beldum, Roaming Lati & Sky Pillar (Rayquaza)",
      grassLocations: isEmerald
        ? [
            "MAP_DESERT_UNDERPASS",
            "MAP_SAFARI_ZONE_NORTH",
            "MAP_SAFARI_ZONE_SOUTH",
            "MAP_ARTISAN_CAVE_1F",
            "MAP_ARTISAN_CAVE_B1F",
            "MAP_METEOR_FALLS_STEVENS_CAVE",
          ]
        : ["MAP_SKY_PILLAR_1F", "MAP_SKY_PILLAR_3F", "MAP_SKY_PILLAR_5F"],
      rockSmashLocations: isEmerald ? ["MAP_SAFARI_ZONE_NORTH"] : [],
      staticLocations: isEmerald
        ? [
            "MAP_MOSSDEEP_CITY_STEVENS_HOUSE",
            "MAP_MARINE_CAVE_END",
            "MAP_TERRA_CAVE_END",
            "MAP_BATTLE_FRONTIER_OUTSIDE_EAST",
            "MAP_BATTLE_FRONTIER_LOUNGE6",
          ]
        : ["MAP_MOSSDEEP_CITY_STEVENS_HOUSE", "MAP_SKY_PILLAR_TOP"],
      roamingUnlocked: true,
      secondFossilUnlocked: isEmerald,
      tips: isEmerald
        ? [
            "Pick up Beldum at Steven's House and choose Red (Latias) or Blue (Latios) on your mom's TV.",
            "Visit Desert Underpass (Route 114 Fossil Maniac's house) for Ditto and the second Hoenn Fossil!",
            "Explore the expanded Safari Zone (North & South) for Johto Pokémon, catch Sudowoodo & Smeargle at the Battle Frontier, and trade Skitty for Meowth.",
            "Ask the Weather Institute upstairs for Terra Cave (Groudon) and Marine Cave (Kyogre).",
          ]
        : [
            "Pick up Beldum at Steven's House in Mossdeep and evolve it into Metagross.",
            `Track down roaming ${isRuby ? "Latios" : "Latias"} across Hoenn and climb Sky Pillar with the Mach Bike for Rayquaza.`,
          ],
      missables: isEmerald
        ? [
            {
              pokemonId: 185,
              note: "Only one Sudowoodo exists in Emerald (Battle Frontier East with Wailmer Pail) — save before battling!",
            },
          ]
        : undefined,
    },
  ];
}

// ---------------------------------------------------------------------------
// Kanto Progression (FireRed & LeafGreen)
// ---------------------------------------------------------------------------

function buildKantoSections(
  game: "firered" | "leafgreen",
): readonly OakSectionDef[] {
  const isFR = game === "firered";
  return [
    {
      id: "pre-badge-1",
      shortLabel: "0 Badges",
      title: "Pre-Badge 1 · Before Brock",
      subtitle: "Pallet Town, Routes 1, 2 & 22, and Viridian Forest",
      unlockedMethods: ["grass"],
      grassLocations: [
        "MAP_ROUTE1",
        "MAP_ROUTE2",
        "MAP_ROUTE22",
        "MAP_VIRIDIAN_FOREST",
      ],
      waterLocations: ["MAP_PALLET_TOWN", "MAP_VIRIDIAN_CITY", "MAP_ROUTE22"],
      staticLocations: ["MAP_PALLET_TOWN_PROFESSOR_OAKS_LAB"],
      tips: [
        "Catch and fully evolve your starter, Pidgey (Lv. 36), Rattata, Spearow, Mankey, Caterpie, and Weedle before facing Brock.",
        "Pikachu is in Viridian Forest (5%) — Raichu waits until Celadon's Thunder Stone.",
      ],
    },
    {
      id: "pre-badge-2",
      shortLabel: "1 Badge",
      title: "Pre-Badge 2 · Before Misty",
      subtitle:
        "Mt. Moon, Cerulean, Routes 5–6, Vermilion, S.S. Anne & Diglett's Cave",
      unlockedMethods: ["old-rod"],
      grassLocations: [
        "MAP_ROUTE3",
        "MAP_MT_MOON_1F",
        "MAP_MT_MOON_B1F",
        "MAP_MT_MOON_B2F",
        "MAP_ROUTE4",
        "MAP_ROUTE24",
        "MAP_ROUTE25",
        "MAP_ROUTE5",
        "MAP_ROUTE6",
        "MAP_ROUTE11",
        "MAP_DIGLETTS_CAVE_B1F",
      ],
      waterLocations: [
        "MAP_CERULEAN_CITY",
        "MAP_ROUTE4",
        "MAP_ROUTE24",
        "MAP_ROUTE25",
        "MAP_ROUTE6",
        "MAP_VERMILION_CITY",
        "MAP_ROUTE11",
        "MAP_SSANNE_EXTERIOR",
      ],
      staticLocations: [
        "MAP_ROUTE4_POKEMON_CENTER_1F",
        "MAP_VERMILION_CITY_HOUSE2",
        "MAP_UNDERGROUND_PATH_NORTH_ENTRANCE",
        "MAP_ROUTE11_EAST_ENTRANCE_2F",
        "MAP_ROUTE2_HOUSE",
      ],
      stonesUnlocked: [ITEM_MOON_STONE],
      tips: [
        "Skip Misty at first: clear Cerulean's Rocket burglar to reach Vermilion, S.S. Anne (HM01 Cut), Old Rod, Route 11, and Route 2's Mr. Mime trade (via Diglett's Cave).",
        "Mt. Moon has 2 free Moon Stones and wild Clefairy hold Moon Stones (5%) — Thief or catch Clefairy until you have 4 Moon Stones (Clefable, Wigglytuff, Nidoking, Nidoqueen).",
        "Buy the ₽500 Magikarp at Route 4 Pokémon Center (or fish with Old Rod) and evolve it into Gyarados.",
      ],
      missables: [
        {
          pokemonId: 122,
          note: "Mr. Mime is only obtainable via the Route 2 House trade (for an Abra) — reachable through Diglett's Cave.",
        },
      ],
    },
    {
      id: "pre-badge-3",
      shortLabel: "2 Badges",
      title: "Pre-Badge 3 · Cut, Celadon, Saffron & Safari Zone",
      subtitle:
        "Rock Tunnel, Pokémon Tower, Game Corner, Stones, Good/Super Rods & Fuchsia",
      unlockedMethods: ["good-rod", "super-rod"],
      grassLocations: [
        "MAP_ROUTE9",
        "MAP_ROUTE10",
        "MAP_ROCK_TUNNEL_1F",
        "MAP_ROCK_TUNNEL_B1F",
        "MAP_ROUTE8",
        "MAP_ROUTE7",
        "MAP_POKEMON_TOWER_3F",
        "MAP_POKEMON_TOWER_4F",
        "MAP_POKEMON_TOWER_5F",
        "MAP_POKEMON_TOWER_6F",
        "MAP_POKEMON_TOWER_7F",
        "MAP_ROUTE12",
        "MAP_ROUTE13",
        "MAP_ROUTE14",
        "MAP_ROUTE15",
        "MAP_ROUTE16",
        "MAP_ROUTE17",
        "MAP_ROUTE18",
        "MAP_SAFARI_ZONE_CENTER",
        "MAP_SAFARI_ZONE_EAST",
        "MAP_SAFARI_ZONE_NORTH",
        "MAP_SAFARI_ZONE_WEST",
      ],
      waterLocations: [
        "MAP_ROUTE10",
        "MAP_CELADON_CITY",
        "MAP_ROUTE12",
        "MAP_ROUTE13",
        "MAP_FUCHSIA_CITY",
        "MAP_SAFARI_ZONE_CENTER",
        "MAP_SAFARI_ZONE_EAST",
        "MAP_SAFARI_ZONE_NORTH",
        "MAP_SAFARI_ZONE_WEST",
      ],
      staticLocations: [
        "MAP_CELADON_CITY_CONDOMINIUMS_ROOF_ROOM",
        "MAP_CELADON_CITY_GAME_CORNER_PRIZE_ROOM",
        "MAP_SAFFRON_CITY_DOJO",
        "MAP_SILPH_CO_7F",
        "MAP_ROUTE12",
        "MAP_ROUTE16",
        "MAP_CERULEAN_CITY_HOUSE3",
        "MAP_ROUTE18_EAST_ENTRANCE_2F",
      ],
      stonesUnlocked: [
        ITEM_FIRE_STONE,
        ITEM_WATER_STONE,
        ITEM_THUNDER_STONE,
        ITEM_LEAF_STONE,
      ],
      tips: [
        "Misty's Cascade Badge unlocks Cut — opening Rock Tunnel, Lavender, Celadon, Saffron (bring Tea), and all routes down to Fuchsia & Safari Zone with only 2 Badges!",
        "Buy Fire, Water, Thunder & Leaf Stones on Celadon Dept. Store 4F, and pick up Good Rod (Fuchsia) & Super Rod (Route 12).",
        `Game Corner gives Porygon, Dratini, and ${isFR ? "Scyther" : "Pinsir"}. Don't forget the Jynx trade in Cerulean (Poliwhirl) and Lickitung trade on Route 18.`,
        "You can challenge Koga as Badge 3 immediately after this section to unlock Surf.",
      ],
      missables: [
        {
          pokemonId: 143,
          note: "Only two Snorlax exist (Routes 12 & 16) — save before playing the Poké Flute!",
        },
        {
          pokemonId: 131,
          note: "Claim the gift Lapras inside Silph Co. 7F.",
        },
      ],
    },
    {
      id: "pre-badge-4-6",
      shortLabel: "3–5 Badges",
      title: "Pre-Badge 6 · Surf, Power Plant & Cinnabar",
      subtitle: "Routes 19–21, Power Plant, Pokémon Mansion & Fossil Lab",
      unlockedMethods: ["surf"],
      grassLocations: [
        "MAP_POWER_PLANT",
        "MAP_POKEMON_MANSION_1F",
        "MAP_POKEMON_MANSION_2F",
        "MAP_POKEMON_MANSION_3F",
        "MAP_POKEMON_MANSION_B1F",
        "MAP_ROUTE21_NORTH",
        "MAP_ROUTE21_SOUTH",
      ],
      waterLocations: [
        "MAP_ROUTE19",
        "MAP_ROUTE20",
        "MAP_ROUTE21_NORTH",
        "MAP_ROUTE21_SOUTH",
        "MAP_CINNABAR_ISLAND",
      ],
      staticLocations: [
        "MAP_POWER_PLANT",
        "MAP_CINNABAR_ISLAND_POKEMON_LAB_EXPERIMENT_ROOM",
        "MAP_CINNABAR_ISLAND_POKEMON_LAB_LOUNGE",
      ],
      tips: [
        "Koga's Soul Badge unlocks Surf: visit Power Plant (Zapdos, Electabuzz in FR), Route 21 (Tangela), and Cinnabar Island (Pokémon Mansion).",
        "Revive your Mt. Moon Fossil (Omanyte or Kabuto) and Old Amber (Aerodactyl from Pewter Museum behind Cut) at Cinnabar Lab.",
        "Beat Erika (Strength) and Blaine next to unlock Seafoam Islands' depths and Bill's ferry to Sevii Islands 1–3.",
      ],
      missables: [
        {
          pokemonId: 145,
          note: "Save before battling Zapdos at the end of Power Plant.",
        },
      ],
    },
    {
      id: "pre-badge-8",
      shortLabel: "6–7 Badges",
      title: "Pre-Badge 8 · Strength, Seafoam & Sevii 1–3",
      subtitle:
        "Seafoam Islands (Articuno), One–Three Island, Mt. Ember & Berry Forest",
      unlockedMethods: ["rock-smash"],
      grassLocations: [
        "MAP_SEAFOAM_ISLANDS_1F",
        "MAP_SEAFOAM_ISLANDS_B1F",
        "MAP_SEAFOAM_ISLANDS_B2F",
        "MAP_SEAFOAM_ISLANDS_B3F",
        "MAP_SEAFOAM_ISLANDS_B4F",
        "MAP_ONE_ISLAND_KINDLE_ROAD",
        "MAP_ONE_ISLAND_TREASURE_BEACH",
        "MAP_MT_EMBER_EXTERIOR",
        "MAP_MT_EMBER_SUMMIT_PATH_1F",
        "MAP_MT_EMBER_SUMMIT_PATH_2F",
        "MAP_MT_EMBER_SUMMIT_PATH_3F",
        "MAP_TWO_ISLAND_CAPE_BRINK",
        "MAP_THREE_ISLAND_BOND_BRIDGE",
        "MAP_THREE_ISLAND_BERRY_FOREST",
      ],
      waterLocations: [
        "MAP_SEAFOAM_ISLANDS_B3F",
        "MAP_SEAFOAM_ISLANDS_B4F",
        "MAP_ONE_ISLAND",
        "MAP_ONE_ISLAND_KINDLE_ROAD",
        "MAP_ONE_ISLAND_TREASURE_BEACH",
        "MAP_TWO_ISLAND_CAPE_BRINK",
        "MAP_THREE_ISLAND_BOND_BRIDGE",
        "MAP_THREE_ISLAND_BERRY_FOREST",
      ],
      rockSmashLocations: [
        "MAP_ROCK_TUNNEL_B1F",
        "MAP_ONE_ISLAND_KINDLE_ROAD",
        "MAP_MT_EMBER_EXTERIOR",
        "MAP_MT_EMBER_SUMMIT_PATH_2F",
      ],
      staticLocations: [
        "MAP_SEAFOAM_ISLANDS_B4F",
        "MAP_MT_EMBER_SUMMIT",
        "MAP_THREE_ISLAND_BERRY_FOREST",
      ],
      tips: [
        "Erika's Strength lets you push boulders in Seafoam Islands to catch Articuno and climb Mt. Ember for Moltres.",
        "Pick up HM06 Rock Smash inside Ember Spa on One Island (Kindle Road), and catch Ponyta & Magmar (LG) on Mt. Ember.",
        "Beat Lt. Surge, Sabrina, and Giovanni to open Victory Road.",
      ],
      missables: [
        {
          pokemonId: 144,
          note: "Save before battling Articuno in Seafoam Islands B4F.",
        },
        {
          pokemonId: 146,
          note: "Save before battling Moltres at Mt. Ember Summit.",
        },
      ],
    },
    {
      id: "pre-e4",
      shortLabel: "8 Badges",
      title: "Pre-Elite Four · Victory Road",
      subtitle: "Route 23 & Victory Road 1F–3F",
      grassLocations: [
        "MAP_ROUTE23",
        "MAP_VICTORY_ROAD_1F",
        "MAP_VICTORY_ROAD_2F",
        "MAP_VICTORY_ROAD_3F",
      ],
      waterLocations: ["MAP_ROUTE23"],
      tips: [
        "Victory Road has Machoke, Onix, Marowak, and Primeape if you still need any Kanto Dex entries.",
        "You will easily have 60+ Kanto Pokémon caught — ready to unlock the National Dex right after the Champion!",
      ],
    },
    {
      id: "post-game",
      shortLabel: "Post-Game",
      title: "Post-Game · National Dex & Sevii 4–7",
      subtitle:
        "Four–Seven Island, Breeding, Cerulean Cave (Mewtwo) & Roaming Beast",
      grassLocations: [
        "MAP_THREE_ISLAND_PORT",
        "MAP_MT_EMBER_RUBY_PATH_1F",
        "MAP_MT_EMBER_RUBY_PATH_B1F",
        "MAP_MT_EMBER_RUBY_PATH_B1F_STAIRS",
        "MAP_MT_EMBER_RUBY_PATH_B2F",
        "MAP_MT_EMBER_RUBY_PATH_B2F_STAIRS",
        "MAP_MT_EMBER_RUBY_PATH_B3F",
        "MAP_FOUR_ISLAND_ICEFALL_CAVE_ENTRANCE",
        "MAP_FOUR_ISLAND_ICEFALL_CAVE_1F",
        "MAP_FOUR_ISLAND_ICEFALL_CAVE_B1F",
        "MAP_FOUR_ISLAND_ICEFALL_CAVE_BACK",
        "MAP_FIVE_ISLAND_MEADOW",
        "MAP_FIVE_ISLAND_MEMORIAL_PILLAR",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM1",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM2",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM3",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM4",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM5",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM6",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM7",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM8",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM9",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM10",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM11",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM12",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM13",
        "MAP_FIVE_ISLAND_LOST_CAVE_ROOM14",
        "MAP_SIX_ISLAND_WATER_PATH",
        "MAP_SIX_ISLAND_RUIN_VALLEY",
        "MAP_SIX_ISLAND_PATTERN_BUSH",
        "MAP_SEVEN_ISLAND_SEVAULT_CANYON_ENTRANCE",
        "MAP_SEVEN_ISLAND_SEVAULT_CANYON",
        "MAP_SEVEN_ISLAND_TANOBY_RUINS_MONEAN_CHAMBER",
        "MAP_CERULEAN_CAVE_1F",
        "MAP_CERULEAN_CAVE_2F",
        "MAP_CERULEAN_CAVE_B1F",
      ],
      waterLocations: [
        "MAP_FOUR_ISLAND",
        "MAP_FOUR_ISLAND_ICEFALL_CAVE_ENTRANCE",
        "MAP_FOUR_ISLAND_ICEFALL_CAVE_BACK",
        "MAP_FIVE_ISLAND",
        "MAP_FIVE_ISLAND_MEADOW",
        "MAP_FIVE_ISLAND_MEMORIAL_PILLAR",
        "MAP_FIVE_ISLAND_RESORT_GORGEOUS",
        "MAP_FIVE_ISLAND_WATER_LABYRINTH",
        "MAP_SIX_ISLAND_WATER_PATH",
        "MAP_SIX_ISLAND_RUIN_VALLEY",
        "MAP_SIX_ISLAND_GREEN_PATH",
        "MAP_SIX_ISLAND_OUTCAST_ISLAND",
        "MAP_SEVEN_ISLAND_TRAINER_TOWER",
        "MAP_SEVEN_ISLAND_TANOBY_RUINS",
        "MAP_CERULEAN_CAVE_1F",
        "MAP_CERULEAN_CAVE_B1F",
      ],
      rockSmashLocations: [
        "MAP_MT_EMBER_RUBY_PATH_1F",
        "MAP_MT_EMBER_RUBY_PATH_B1F",
        "MAP_MT_EMBER_RUBY_PATH_B1F_STAIRS",
        "MAP_MT_EMBER_RUBY_PATH_B2F",
        "MAP_MT_EMBER_RUBY_PATH_B2F_STAIRS",
        "MAP_MT_EMBER_RUBY_PATH_B3F",
        "MAP_SEVEN_ISLAND_SEVAULT_CANYON",
        "MAP_CERULEAN_CAVE_1F",
        "MAP_CERULEAN_CAVE_2F",
        "MAP_CERULEAN_CAVE_B1F",
      ],
      staticLocations: [
        "MAP_FIVE_ISLAND_WATER_LABYRINTH",
        "MAP_CERULEAN_CAVE_B1F",
      ],
      roamingUnlocked: true,
      stonesUnlocked: [ITEM_SUN_STONE],
      unlocksBreeding: true,
      unlocksNationalDex: true,
      tips: [
        "With the National Dex, Golbat → Crobat, Chansey → Blissey, and Gloom → Bellossom (Sun Stone in Six Island Ruin Valley) finally unlock!",
        "Four Island Day Care + Ditto lets you breed the other 2 Kanto Eeveelutions, Tyrogue (for all 3 Hitmons), plus Pichu, Cleffa, Igglybuff, Smoochum, and Elekid/Magby.",
        "Note: FireRed/LeafGreen have no internal clock (no Espeon/Umbreon) and no Sea/Lax Incense (no Azurill/Wynaut).",
        "Obtaining the National Dex unlocks your starter's roaming Legendary Beast; fix the Network Machine with the Ruby & Sapphire to unlock Cerulean Cave (Mewtwo).",
      ],
      missables: [
        {
          pokemonId: 150,
          note: "Save before battling Lv. 70 Mewtwo in Cerulean Cave B1F.",
        },
        {
          pokemonId: 243,
          note: "In FRLG, Roar permanently deletes Raikou/Entei from the save! Use Master Ball or Mean Look/Shadow Tag.",
        },
        {
          pokemonId: 244,
          note: "In FRLG, Roar permanently deletes Raikou/Entei from the save! Use Master Ball or Mean Look/Shadow Tag.",
        },
      ],
    },
  ];
}

const SECTIONS_BY_GAME: Record<Game, readonly OakSectionDef[]> = {
  ruby: buildHoennSections("ruby"),
  sapphire: buildHoennSections("sapphire"),
  emerald: buildHoennSections("emerald"),
  firered: buildKantoSections("firered"),
  leafgreen: buildKantoSections("leafgreen"),
};

/** Ordered Professor Oak Challenge milestone sections for `game`. */
export function getOakSections(game: Game): readonly OakSectionDef[] {
  return SECTIONS_BY_GAME[game];
}
