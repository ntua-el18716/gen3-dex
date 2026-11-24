import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { PokeballIcon } from "@/components/pokeball-mark";
import { ScreenHeader } from "@/components/screen-header";
import { TeamCard } from "@/components/teams/team-card";
import { Card, IconButton, SectionTitle, Segmented } from "@/components/ui";
import { purposeName } from "@/lib/team-labels";
import { isFrontier, TEAM_PURPOSES } from "@/lib/teams";
import { useCurrentGame } from "@/state/current-game";
import { useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

type TeamFilter = "all" | "walkthrough" | "frontier";

/** The user's saved teams, grouped by purpose with quick filtering. */
export default function TeamsScreen() {
  const { teams, createTeam } = useTeams();
  const { game } = useCurrentGame();
  const colors = useColors();
  const [filter, setFilter] = useState<TeamFilter>("all");

  const create = () =>
    router.push({
      pathname: "/teams/[id]",
      params: {
        id: createTeam(game, filter === "frontier" ? "tower" : "walkthrough"),
      },
    });

  const walkthroughCount = teams.filter((t) => !isFrontier(t.purpose)).length;
  const frontierCount = teams.length - walkthroughCount;
  const showFilter = walkthroughCount > 0 && frontierCount > 0;

  const visibleTeams = teams.filter((t) => {
    if (filter === "walkthrough") return !isFrontier(t.purpose);
    if (filter === "frontier") return isFrontier(t.purpose);
    return true;
  });

  return (
    <ScrollView contentContainerClassName="pb-12">
      <ScreenHeader
        title="Teams"
        subtitle={
          teams.length > 0
            ? `${teams.length} saved ${teams.length === 1 ? "team" : "teams"}`
            : "Playthrough & Battle Frontier builder"
        }
        actions={
          <>
            <IconButton
              name={{
                ios: "square.and.arrow.down",
                android: "download",
                web: "download",
              }}
              label="Import teams"
              onPress={() => router.push("/teams/import")}
            />
            <IconButton
              name={{ ios: "plus", android: "add", web: "add" }}
              label="New team"
              onPress={create}
            />
          </>
        }
      />
      {teams.length === 0 ? (
        <View className="px-4 pt-2">
          <Card className="items-center gap-4 p-6">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-sunken">
              <PokeballIcon size={32} color={colors.accent} filled />
            </View>
            <View className="items-center gap-1.5">
              <Text className="text-title font-bold tracking-tight text-ink">
                Build your first team
              </Text>
              <Text className="text-center text-callout text-ink-muted">
                Plan playthrough squads and Battle Frontier teams with real Gen
                3 stats, moves, items, EVs, IVs, and full type coverage.
              </Text>
            </View>
            <View className="w-full gap-2.5 pt-1">
              <Pressable
                onPress={create}
                role="button"
                className="h-12 flex-row items-center justify-center gap-2 rounded-tile bg-accent active:opacity-80"
              >
                <SymbolView
                  name={{ ios: "plus", android: "add", web: "add" }}
                  tintColor={colors["on-accent"]}
                  size={18}
                />
                <Text className="text-body font-bold text-on-accent">
                  Create a team
                </Text>
              </Pressable>
              <Pressable
                onPress={() => router.push("/teams/import")}
                role="button"
                className="h-11 flex-row items-center justify-center gap-2 rounded-tile bg-sunken active:opacity-70"
              >
                <SymbolView
                  name={{
                    ios: "square.and.arrow.down",
                    android: "download",
                    web: "download",
                  }}
                  tintColor={colors.ink}
                  size={16}
                />
                <Text className="text-callout font-semibold text-ink">
                  Import Showdown text
                </Text>
              </Pressable>
            </View>
          </Card>
        </View>
      ) : (
        <View className="gap-5 px-4 pt-1">
          {showFilter && (
            <Segmented
              options={[
                { value: "all" as TeamFilter, label: `All (${teams.length})` },
                {
                  value: "walkthrough" as TeamFilter,
                  label: `Playthrough (${walkthroughCount})`,
                },
                {
                  value: "frontier" as TeamFilter,
                  label: `Frontier (${frontierCount})`,
                },
              ]}
              value={filter}
              onChange={setFilter}
              fill
              small
            />
          )}

          {TEAM_PURPOSES.map((purpose) => {
            const group = visibleTeams.filter((t) => t.purpose === purpose);
            if (group.length === 0) return null;
            return (
              <View key={purpose} className="gap-2.5">
                <SectionTitle>{purposeName(purpose)}</SectionTitle>
                <View className="gap-3">
                  {group.map((t) => (
                    <TeamCard key={t.id} team={t} />
                  ))}
                </View>
              </View>
            );
          })}

          <View className="flex-row gap-2.5 pt-1">
            <Pressable
              onPress={() => router.push("/teams/import")}
              role="button"
              className="h-11 flex-1 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-75"
            >
              <SymbolView
                name={{
                  ios: "square.and.arrow.down",
                  android: "download",
                  web: "download",
                }}
                tintColor={colors.ink}
                size={16}
              />
              <Text className="text-callout font-semibold text-ink">
                Import
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push("/teams/backup")}
              role="button"
              className="h-11 flex-1 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-75"
            >
              <SymbolView
                name={{
                  ios: "square.and.arrow.up",
                  android: "ios_share",
                  web: "ios_share",
                }}
                tintColor={colors.accent}
                size={16}
              />
              <Text className="text-callout font-semibold text-accent">
                Export all
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
}
