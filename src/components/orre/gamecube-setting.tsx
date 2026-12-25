import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Switch, Text, View } from "react-native";

import { Card, Chevron, Divider, SectionTitle } from "@/components/ui";
import { useGameCube } from "@/state/gamecube";
import { useColors } from "@/theme/theme";

/** Settings: turns the GameCube pages on, with a way in once they are. */
export function GameCubeSetting() {
  const colors = useColors();
  const { showGameCube, setShowGameCube } = useGameCube();
  return (
    <View className="gap-2">
      <SectionTitle>GameCube</SectionTitle>
      <Card>
        <View className="flex-row items-center justify-between gap-4 p-4">
          <View className="flex-1 flex-row items-center gap-3">
            <View className="h-9 w-9 items-center justify-center rounded-tile bg-sunken">
              <SymbolView
                name={{
                  ios: "gamecontroller.fill",
                  android: "sports_esports",
                  web: "sports_esports",
                }}
                tintColor={colors.accent}
                size={18}
              />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-body font-semibold text-ink">
                GameCube games
              </Text>
              <Text className="text-caption text-ink-subtle">
                Shadow Pokémon from Pokémon Colosseum and XD, and XD’s Purify
                Chamber and Poké Spots. Also shown under Tools on the League
                tab.
              </Text>
            </View>
          </View>
          <Switch
            value={showGameCube}
            onValueChange={setShowGameCube}
            aria-label="GameCube games"
            trackColor={{ false: colors.sunken, true: colors.accent }}
            thumbColor="#FFFFFF"
          />
        </View>
        {showGameCube && (
          <>
            <Divider className="mx-4" />
            <Link href="/orre" asChild>
              <Pressable className="flex-row items-center justify-between gap-3 px-4 py-3.5 active:bg-sunken">
                <Text className="text-body font-semibold text-ink">
                  Shadow Pokémon
                </Text>
                <Chevron />
              </Pressable>
            </Link>
          </>
        )}
      </Card>
    </View>
  );
}
