import "../global.css";

import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { DatabaseErrorBoundary } from "@/components/database-error-boundary";
import { DatabaseProvider } from "@/db";
import { AppSettingsProvider } from "@/state/app-settings";
import { BreedingGoalsProvider } from "@/state/breeding-goals";
import { CurrentGameProvider } from "@/state/current-game";
import { DexTrackerProvider } from "@/state/dex-tracker";
import { GameCubeProvider, useGameCube } from "@/state/gamecube";
import { FrontierSymbolsProvider } from "@/state/frontier-symbols";
import { NuzlockeProvider } from "@/state/nuzlocke";
import { OakChallengeProvider } from "@/state/oak-challenge";
import { PurifyChamberProvider } from "@/state/purify-chamber";
import { ShadowTrackerProvider } from "@/state/shadow-tracker";
import { TeamsProvider } from "@/state/teams";
import { AppThemeProvider, useColors } from "@/theme/theme";

export default function RootLayout() {
  return (
    // Gestures (the Town Map's pinch and drag) need a root view.
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* The current game comes first: its colour is the theme's accent. */}
      <CurrentGameProvider>
        <AppThemeProvider>
          <AppSettingsProvider>
            <DatabaseErrorBoundary>
              <DatabaseProvider>
                <DexTrackerProvider>
                  <FrontierSymbolsProvider>
                    <NuzlockeProvider>
                      <BreedingGoalsProvider>
                        <OakChallengeProvider>
                          <TeamsProvider>
                            <GameCubeProvider>
                              <ShadowTrackerProvider>
                                <PurifyChamberProvider>
                                  <ThemedStack />
                                </PurifyChamberProvider>
                              </ShadowTrackerProvider>
                            </GameCubeProvider>
                          </TeamsProvider>
                        </OakChallengeProvider>
                      </BreedingGoalsProvider>
                    </NuzlockeProvider>
                  </FrontierSymbolsProvider>
                </DexTrackerProvider>
              </DatabaseProvider>
            </DatabaseErrorBoundary>
          </AppSettingsProvider>
        </AppThemeProvider>
      </CurrentGameProvider>
    </GestureHandlerRootView>
  );
}

/**
 * The tabs are one screen of this stack, so pages opened from a tab (a
 * Pokémon) slide in over the tab bar instead of inside it.
 */
function ThemedStack() {
  const colors = useColors();
  const { showGameCube } = useGameCube();
  return (
    <Stack
      screenOptions={{
        // The header blends into the page instead of sitting on a bar.
        headerStyle: { backgroundColor: colors.canvas },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: "700" },
        headerTintColor: colors.ink,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      {/* Each tab draws its own header (ScreenHeader). */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      {/* Choosing a Pokémon, move, item or nature slides up over the editor. */}
      <Stack.Screen
        name="teams/[id]/pick"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen
        name="teams/[id]/export"
        options={{ presentation: "modal" }}
      />
      <Stack.Screen name="teams/backup" options={{ presentation: "modal" }} />
      <Stack.Screen name="teams/import" options={{ presentation: "modal" }} />
      {/* Out of reach, even by link, while the Settings switch is off. */}
      <Stack.Protected guard={showGameCube}>
        <Stack.Screen name="orre/index" />
        <Stack.Screen name="orre/[id]" />
        <Stack.Screen name="orre/teams" />
        <Stack.Screen name="orre/spots" />
        <Stack.Screen name="orre/chamber/index" />
        <Stack.Screen name="orre/chamber/[set]" />
        <Stack.Screen
          name="orre/chamber/pick"
          options={{ presentation: "modal" }}
        />
      </Stack.Protected>
    </Stack>
  );
}
