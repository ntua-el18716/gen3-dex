/**
 * This app's own facts, for the files that Gen 3 and Gen 4 Companion share
 * (gen4-dex's shared-design.json lists them). Each app has its own version of
 * this file, with the same names.
 */
export const GENERATION = 3;
export const APP_NAME = "Gen 3 Companion";
/** Used in file names, e.g. backups. */
export const APP_SLUG = "gen3-companion";

/** The last National Dex number. */
export const MAX_DEX_ID = 386;

/** The game picker until the user chooses one in Settings. */
export const DEFAULT_GAME_PICKER: "menu" | "buttons" = "menu";

/** Shown on the empty Breeding tab: a Pokémon worth breeding. */
export const BREEDING_EXAMPLE_ID = 373;
export const EVERSTONE_ID = 195;

/**
 * Sprites on cards: the drawn size, and how far the empty space around the
 * Pokémon may overlap what's above and below it. CARD_SPRITE is for the
 * Pokédex rows and evolution cards, GRID_SPRITE for the wide-screen grid
 * (twice the game's own size, so the pixels stay even).
 */
export const CARD_SPRITE = { size: 72, overlap: 0 };
export const GRID_SPRITE = { size: 128, overlap: 0 };
