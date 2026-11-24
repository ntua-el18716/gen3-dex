import { useDeferredValue, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import { BreedingRulesTab } from "@/components/breeding/breeding-rules-tab";
import { EggGroupsTab } from "@/components/breeding/egg-groups-tab";
import { EggMovesTab } from "@/components/breeding/egg-moves-tab";
import { GamePicker } from "@/components/game-picker";
import { ScreenHeader } from "@/components/screen-header";
import { Segmented } from "@/components/ui";
import { useDb } from "@/db";
import { listEggGroupCatalog, listEggMoveSpecies } from "@/db/breeding-queries";
import { GAME_INFO } from "@/lib/games";
import { useCurrentGame } from "@/state/current-game";

type BreedingTab = "moves" | "groups" | "rules";

const TAB_OPTIONS: { value: BreedingTab; label: string }[] = [
  { value: "moves", label: "Egg Moves" },
  { value: "groups", label: "Egg Groups" },
  { value: "rules", label: "IVs & Rules" },
];

/** Optional Breeding tab: Egg Move Finder, Egg Group Explorer, and Gen 3 IV & breeding rules. */
export default function BreedingScreen() {
  const db = useDb();
  const { game } = useCurrentGame();
  const deferredGame = useDeferredValue(game);
  const [tab, setTab] = useState<BreedingTab>("moves");

  const eggMoveEntries = useMemo(
    () => listEggMoveSpecies(db, deferredGame),
    [db, deferredGame],
  );
  const eggGroupCatalog = useMemo(() => listEggGroupCatalog(db), [db]);

  return (
    <ScrollView
      contentContainerClassName="pb-12"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
    >
      <ScreenHeader
        title="Breeding"
        subtitle={`Egg moves, groups & IV rules · ${GAME_INFO[game].name}`}
      >
        <GamePicker />
      </ScreenHeader>

      <View className="gap-4 px-4 pt-2">
        <Segmented
          options={TAB_OPTIONS}
          value={tab}
          onChange={setTab}
          fill
          small
        />

        {tab === "moves" && (
          <EggMovesTab entries={eggMoveEntries} game={deferredGame} />
        )}
        {tab === "groups" && (
          <EggGroupsTab catalog={eggGroupCatalog} game={deferredGame} />
        )}
        {tab === "rules" && <BreedingRulesTab game={deferredGame} />}
      </View>
    </ScrollView>
  );
}
