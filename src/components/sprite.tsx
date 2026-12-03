import { Image, type ImageProps, type ImageStyle } from "expo-image";
import { Platform, View } from "react-native";

import type { Game } from "@/db/schema";
import {
  castformShinySprites,
  castformSprites,
  frlgFrontShinySprites,
  frlgFrontSprites,
  frontShinySprites,
  frontSprites,
  gameFrontShinySprites,
  gameFrontSprites,
  type CastformForm,
} from "@/generated/sprites";
import { useCurrentGame } from "@/state/current-game";

// Browsers smooth scaled images; pixel art should stay blocky. (Not a React
// Native style property, so it's only added on web, where it's passed to CSS.)
const PIXELATED =
  Platform.OS === "web"
    ? ({ imageRendering: "pixelated" } as unknown as ImageStyle)
    : null;

/**
 * A Pokémon's front sprite, as drawn in the current game: FireRed and
 * LeafGreen redrew most Kanto Pokémon, Deoxys changes form per game (Normal in
 * R/S, Speed in Emerald, Attack in FireRed, Defense in LeafGreen), and
 * everything else uses Emerald's. Stored at 4× so Android only downscales.
 */
export function Sprite({
  id,
  size = 64,
  shiny = false,
  preloadShiny = false,
  game,
  castformForm,
}: {
  id: number;
  size?: number;
  shiny?: boolean;
  /** Keep both normal and shiny decoded in memory so the first toggle is instant. */
  preloadShiny?: boolean;
  /** Draw as in this game instead of the current one (e.g. the Frontier). */
  game?: Game;
  /** Optional Castform weather form (id 351). */
  castformForm?: CastformForm;
}) {
  const current = useCurrentGame().game;
  const activeGame = game ?? current;
  const frlg = activeGame === "firered" || activeGame === "leafgreen";

  const formKey =
    id === 351 && castformForm && castformForm !== "normal"
      ? castformForm
      : null;

  const gameSpecific = gameFrontSprites[`${activeGame}:${id}`];
  const frlgSpecific = frlg ? frlgFrontSprites[id] : undefined;

  const normalSource =
    (formKey ? castformSprites[formKey] : undefined) ??
    gameSpecific ??
    frlgSpecific ??
    frontSprites[id];

  const shinySource =
    (formKey ? castformShinySprites[formKey] : undefined) ??
    gameFrontShinySprites[`${activeGame}:${id}`] ??
    (frlg ? frlgFrontShinySprites[id] : undefined) ??
    frontShinySprites[id];

  const source = (shiny ? (shinySource ?? normalSource) : normalSource) as
    | ImageProps["source"]
    | undefined;
  const fallback = normalSource as ImageProps["placeholder"];

  // Only vary recyclingKey when the underlying sprite asset actually differs
  // (e.g. Castform form, Deoxys per-game form, or FRLG vs RSE Kanto art) so
  // switching between Ruby/Sapphire/Emerald doesn't reload unchanged sprites.
  const variant =
    formKey ?? (gameSpecific ? activeGame : frlgSpecific ? "frlg" : "rse");

  if (preloadShiny && shinySource) {
    return (
      <View style={{ width: size, height: size }}>
        <Image
          source={normalSource as ImageProps["source"]}
          contentFit="contain"
          transition={0}
          cachePolicy="memory-disk"
          recyclingKey={`${id}:${variant}:normal`}
          style={[
            { position: "absolute", inset: 0, opacity: shiny ? 0 : 1 },
            PIXELATED,
          ]}
        />
        <Image
          source={shinySource as ImageProps["source"]}
          contentFit="contain"
          transition={0}
          cachePolicy="memory-disk"
          recyclingKey={`${id}:${variant}:shiny`}
          style={[
            { position: "absolute", inset: 0, opacity: shiny ? 1 : 0 },
            PIXELATED,
          ]}
        />
      </View>
    );
  }

  return (
    <Image
      source={source}
      // Keep the normal sprite visible while a shiny sprite loads for the first time,
      // and avoid resetting the image view when toggling shiny on the same species.
      placeholder={shiny ? fallback : undefined}
      placeholderContentFit="contain"
      contentFit="contain"
      transition={0}
      cachePolicy="memory-disk"
      recyclingKey={`${id}:${variant}`}
      style={[{ width: size, height: size }, PIXELATED]}
    />
  );
}
