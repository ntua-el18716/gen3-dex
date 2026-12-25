/**
 * Pokémon XD's three Poké Spots, its only wild Pokémon, and Duking's trades
 * for the rarest of each. Species, levels and rates are the US disc's (a test
 * compares them with `pokeSpots` in scripts/orre/xd-us-teams.json). Serebii's
 * 60/30/10 is wrong. Trades are hand-written from Bulbapedia and Serebii.
 */
export type PokeSpot = {
  name: string;
  wild: {
    pokemonId: number;
    minLevel: number;
    maxLevel: number;
    rate: number;
  }[];
  /** What Duking gives for this spot's rarest Pokémon. */
  trade: {
    wantsId: number;
    givesId: number;
    level: number;
    /** The moves it's worth trading for. */
    moves: string[];
  };
};

export const POKE_SPOTS: PokeSpot[] = [
  {
    name: "Rock Poké Spot",
    wild: [
      { pokemonId: 27, minLevel: 10, maxLevel: 23, rate: 50 },
      { pokemonId: 207, minLevel: 10, maxLevel: 20, rate: 35 },
      { pokemonId: 328, minLevel: 10, maxLevel: 20, rate: 15 },
    ],
    trade: {
      wantsId: 328,
      givesId: 307,
      level: 20,
      moves: ["Shadow Ball", "DynamicPunch"],
    },
  },
  {
    name: "Oasis Poké Spot",
    wild: [
      { pokemonId: 187, minLevel: 10, maxLevel: 20, rate: 50 },
      { pokemonId: 231, minLevel: 10, maxLevel: 20, rate: 35 },
      { pokemonId: 283, minLevel: 10, maxLevel: 20, rate: 15 },
    ],
    trade: {
      wantsId: 283,
      givesId: 213,
      level: 20,
      moves: ["Toxic", "Sludge Bomb", "Substitute"],
    },
  },
  {
    name: "Cave Poké Spot",
    wild: [
      { pokemonId: 41, minLevel: 10, maxLevel: 21, rate: 50 },
      { pokemonId: 304, minLevel: 10, maxLevel: 21, rate: 35 },
      { pokemonId: 194, minLevel: 10, maxLevel: 21, rate: 15 },
    ],
    trade: {
      wantsId: 194,
      givesId: 246,
      level: 20,
      moves: ["Dragon Dance", "Outrage"],
    },
  },
];

/** Every species you can have from the Poké Spots, trades included. */
export const POKE_SPOT_SPECIES: number[] = POKE_SPOTS.flatMap((s) => [
  ...s.wild.map((w) => w.pokemonId),
  s.trade.givesId,
]);

/** How to get a species from a Poké Spot or Duking, or null. */
export function pokeSpotSource(
  pokemonId: number,
): { place: string; detail: string } | null {
  for (const spot of POKE_SPOTS) {
    const wild = spot.wild.find((w) => w.pokemonId === pokemonId);
    if (wild)
      return {
        place: spot.name,
        detail: `Lv ${wild.minLevel}–${wild.maxLevel} · ${wild.rate}%`,
      };
    if (spot.trade.givesId === pokemonId)
      return {
        place: "Trade with Duking in Pyrite Town",
        detail: `Lv ${spot.trade.level} · for the rare Pokémon of the ${spot.name}`,
      };
  }
  return null;
}
