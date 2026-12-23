import type { Game } from "@/db/schema";

import type { Rgb } from "./colors";

/**
 * The selected game's colour is the app's accent. Dark mode uses lighter
 * versions (like palette.json's own accent), with dark text on top.
 */
export const GAME_ACCENTS: Record<"light" | "dark", Record<Game, Rgb>> = {
  light: {
    ruby: [192, 57, 43],
    sapphire: [37, 99, 235],
    emerald: [5, 150, 105],
    firered: [234, 88, 12],
    leafgreen: [77, 124, 15],
  },
  dark: {
    ruby: [248, 113, 113],
    sapphire: [96, 165, 250],
    emerald: [52, 211, 153],
    firered: [251, 146, 60],
    leafgreen: [163, 230, 53],
  },
};
