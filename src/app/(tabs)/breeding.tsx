import { useDeferredValue } from "react";
import { ScrollView, View } from "react-native";

import { BreedingRulesTab } from "@/components/breeding/breeding-rules-tab";
import { GamePicker } from "@/components/game-picker";
import { ScreenHeader } from "@/components/screen-header";
import { GAME_INFO } from "@/lib/games";
import { useCurrentGame } from "@/state/current-game";

/** Optional Breeding tab: Gen 3 IV inheritance and breeding rules. */
export default function BreedingScreen() {
  const { game } = useCurrentGame();
  const deferredGame = useDeferredValue(game);

  return (
    <ScrollView contentContainerClassName="pb-12">
      <ScreenHeader
        title="Breeding"
        subtitle={`Gen 3 IV & Day Care guide · ${GAME_INFO[game].name}`}
      >
        <GamePicker />
      </ScreenHeader>

      <View className="px-4 pt-2">
        <BreedingRulesTab game={deferredGame} />
      </View>
    </ScrollView>
  );
}
