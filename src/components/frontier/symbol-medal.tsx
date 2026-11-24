import { Image, type ImageProps, type ImageStyle } from "expo-image";
import { Platform, View } from "react-native";

import type { FrontierFacility } from "@/db/schema";
import { FRONTIER_SYMBOL_IMAGES } from "@/generated/frontier-map-image";
import type { SymbolTier } from "@/lib/frontier-symbols";

const PIXELATED =
  Platform.OS === "web"
    ? ({ imageRendering: "pixelated" } as unknown as ImageStyle)
    : null;

/**
 * Renders an official Pokémon Emerald Frontier Symbol medal (4× crisp 64×64).
 * Unearned ("none") shows a dimmed silhouette of the Silver medal; "silver"
 * and "gold" render full-brightness Silver / Gold palettes from pokeemerald.
 */
export function SymbolMedal({
  facility,
  tier,
  size = 28,
}: {
  facility: FrontierFacility;
  tier: SymbolTier;
  size?: number;
}) {
  const assets = FRONTIER_SYMBOL_IMAGES[facility];
  const source = (
    tier === "gold" ? assets.gold : assets.silver
  ) as ImageProps["source"];

  return (
    <View
      style={{
        width: size,
        height: size,
        opacity: tier === "none" ? 0.45 : 1,
      }}
    >
      <Image
        source={source}
        contentFit="contain"
        transition={0}
        cachePolicy="memory-disk"
        style={[{ width: size, height: size }, PIXELATED]}
      />
    </View>
  );
}
