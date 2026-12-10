import { SymbolView } from "expo-symbols";
import { View } from "react-native";

import { SymbolMedal } from "@/components/frontier/symbol-medal";
import type { Game } from "@/db/schema";
import { facilityInfo } from "@/lib/frontier-facilities";
import { isFrontier, type TeamPurpose } from "@/lib/teams";
import { GAME_ACCENTS } from "@/theme/colors";

/**
 * What a team is for, as a coloured tile: the facility's official Emerald
 * Frontier Symbol medal in its colour, or a map in the game's colour for a
 * walkthrough.
 */
export function PurposeIcon({
  purpose,
  game,
  size = 40,
}: {
  purpose: TeamPurpose;
  game: Game;
  size?: number;
}) {
  const facility =
    isFrontier(purpose) && purpose !== "frontier"
      ? facilityInfo(purpose)
      : undefined;
  const [r, g, b] = GAME_ACCENTS.light[game];

  if (purpose === "frontier") {
    return (
      <View
        className="items-center justify-center"
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: "#10B98124",
          borderWidth: 1,
          borderColor: "#10B98155",
        }}
      >
        <SymbolView
          name={{
            ios: "trophy.fill",
            android: "emoji_events",
            web: "emoji_events",
          }}
          tintColor="#059669"
          size={Math.round(size * 0.56)}
        />
      </View>
    );
  }

  if (facility) {
    return (
      <View
        className="items-center justify-center"
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: `${facility.color}24`,
          borderWidth: 1,
          borderColor: `${facility.color}55`,
        }}
      >
        <SymbolMedal
          facility={facility.key}
          tier="gold"
          size={Math.round(size * 0.72)}
        />
      </View>
    );
  }

  return (
    <View
      className="items-center justify-center"
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.3,
        backgroundColor: `rgb(${r}, ${g}, ${b})`,
      }}
    >
      <SymbolView
        name={{ ios: "map.fill", android: "map", web: "map" }}
        tintColor="#FFFFFF"
        size={size * 0.55}
      />
    </View>
  );
}
