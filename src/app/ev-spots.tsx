import { Link, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { Sprite } from "@/components/sprite";
import { Card, Chevron, Pills, Segmented, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import { getEvTrainingSpots } from "@/db/ev-queries";
import { STATS, type Stat } from "@/db/schema";
import {
  encountersForEvs,
  type EvBonus,
  type EvMethodFilter,
  type EvSpot,
} from "@/lib/ev-spots";
import { GAME_INFO } from "@/lib/games";
import { METHOD_LABELS } from "@/lib/places";
import { DISPLAY_STATS, STAT_NAME, STAT_SHORT } from "@/lib/stat-labels";
import { useCurrentGame } from "@/state/current-game";

const METHOD_FILTERS: { value: EvMethodFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "grass", label: "Walking" },
  { value: "surf", label: "Surfing" },
  { value: "fishing", label: "Fishing" },
  { value: "rock-smash", label: "Rock Smash" },
];

const BONUS_OPTIONS: { value: EvBonus; label: string; a11yLabel: string }[] = [
  { value: 1, label: "1×", a11yLabel: "Normal EVs" },
  { value: 2, label: "2×", a11yLabel: "Macho Brace or Pokérus" },
  { value: 4, label: "4×", a11yLabel: "Macho Brace and Pokérus" },
];

const BONUS_NOTE: Record<EvBonus, string> = {
  1: "Normal EVs (1×)",
  2: "Macho Brace or Pokérus (2×)",
  4: "Macho Brace + Pokérus (4×)",
};

function parseStat(raw?: string): Stat {
  return STATS.includes(raw as Stat) ? (raw as Stat) : "attack";
}

/**
 * Ranks wild encounter spots in the current Gen 3 game by expected EVs per
 * encounter for the chosen stat. Excludes Safari Zone (no battles).
 */
export default function EvSpotsScreen() {
  const params = useLocalSearchParams<{ stat?: string }>();
  const db = useDb();
  const { game } = useCurrentGame();
  const [stat, setStat] = useState<Stat>(() => parseStat(params.stat));
  const [method, setMethod] = useState<EvMethodFilter>("all");
  const [pureOnly, setPureOnly] = useState(false);
  const [bonus, setBonus] = useState<EvBonus>(1);

  const spots = useMemo(
    () => getEvTrainingSpots(db, game, stat, { pureOnly, method }),
    [db, game, stat, pureOnly, method],
  );

  const gameName = GAME_INFO[game].name;

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: "EV training" }} />
      <FlatList
        data={spots}
        keyExtractor={(s) => `${s.locationId}-${s.method}`}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="gap-3 pb-4 pt-2">
            <GamePicker />

            <Segmented
              options={DISPLAY_STATS.map((s) => ({
                value: s,
                label: STAT_SHORT[s],
                a11yLabel: STAT_NAME[s],
              }))}
              value={stat}
              onChange={setStat}
              tone="accent"
              fill
              small
            />

            <Pills
              options={METHOD_FILTERS}
              value={method}
              onChange={setMethod}
            />

            <View className="flex-row items-center justify-between gap-2">
              <View className="gap-1">
                <Segmented
                  options={BONUS_OPTIONS}
                  value={bonus}
                  onChange={setBonus}
                  small
                />
                <Text className="px-0.5 text-micro text-ink-subtle">
                  {BONUS_NOTE[bonus]}
                </Text>
              </View>

              <Pressable
                onPress={() => setPureOnly((p) => !p)}
                role="switch"
                aria-checked={pureOnly}
                className={`h-9 flex-row items-center rounded-full px-3.5 active:opacity-60 ${
                  pureOnly ? "bg-ink" : "bg-surface"
                }`}
              >
                <Text
                  className={`text-caption font-semibold ${
                    pureOnly ? "text-canvas" : "text-ink"
                  }`}
                >
                  100% pure only
                </Text>
              </Pressable>
            </View>

            <Text className="px-1 text-caption text-ink-muted">
              Best {STAT_NAME[stat]} EV spots in {gameName} (Safari Zone
              excluded). Tap a spot for its full encounter table.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View className="mb-3">
            <EvSpotCard spot={item} stat={stat} bonus={bonus} />
          </View>
        )}
        ListEmptyComponent={
          <Card className="gap-1.5 p-5">
            <Text className="text-body font-semibold text-ink">
              No matching spots
            </Text>
            <Text className="text-callout text-ink-muted">
              {pureOnly
                ? `No 100% pure ${STAT_NAME[stat]} spot matches this filter in ${gameName}. Turn off “100% pure only” or try another method.`
                : `No wild Pokémon yields ${STAT_NAME[stat]} EVs with this method in ${gameName}.`}
            </Text>
          </Card>
        }
      />
    </View>
  );
}

function EvSpotCard({
  spot,
  stat,
  bonus,
}: {
  spot: EvSpot;
  stat: Stat;
  bonus: EvBonus;
}) {
  const scaledExpected = spot.expectedEvs * bonus;
  const encounters = encountersForEvs(spot.expectedEvs, bonus);
  const levelText =
    spot.minLevel === spot.maxLevel
      ? `Lv ${spot.minLevel}`
      : `Lv ${spot.minLevel}–${spot.maxLevel}`;
  const subtitle = [
    METHOD_LABELS[spot.method],
    levelText,
    spot.roomCount > 1 ? `${spot.roomCount} rooms` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={{ pathname: "/places/[id]", params: { id: spot.locationId } }}
      asChild
    >
      <Pressable className="active:opacity-80">
        <Card className="gap-2.5 p-4">
          <View className="flex-row items-center gap-3">
            <View className="flex-1 gap-0.5">
              <Text className="text-body font-bold text-ink" numberOfLines={1}>
                {spot.name}
              </Text>
              <Text className="text-caption text-ink-muted">{subtitle}</Text>
            </View>
            <View className="items-end">
              <Text
                className="text-headline font-bold text-accent"
                style={TABULAR}
              >
                {scaledExpected.toFixed(2)}
              </Text>
              <Text className="text-micro text-ink-subtle">
                {STAT_SHORT[stat]} / enc
              </Text>
            </View>
            <Chevron />
          </View>

          <View className="flex-row flex-wrap gap-1.5">
            {spot.isPure ? (
              <Tag>100% pure · no unwanted EVs</Tag>
            ) : (
              <Tag>{`${spot.pureChance}% pure`}</Tag>
            )}
            <Tag>
              {spot.isPure
                ? `${encounters} KOs for 252`
                : `~${encounters} enc. for 252`}
            </Tag>
          </View>

          <View className="flex-row flex-wrap gap-1.5 pt-0.5">
            {spot.mons.map((m) => {
              const isPureMon = m.targetEvs > 0 && m.otherEvs === 0;
              const isMixedMon = m.targetEvs > 0 && m.otherEvs > 0;
              return (
                <View
                  key={m.pokemonId}
                  className={`flex-row items-center gap-1 rounded-tile bg-sunken py-0.5 pl-1 pr-2 ${
                    m.targetEvs === 0 ? "opacity-45" : ""
                  }`}
                >
                  <Sprite id={m.pokemonId} size={28} />
                  <Text className="text-caption font-semibold text-ink">
                    {m.name}
                  </Text>
                  <Text
                    className={`text-micro font-semibold ${
                      isPureMon
                        ? "text-accent"
                        : isMixedMon
                          ? "text-ink-muted"
                          : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                  >
                    {m.targetEvs > 0
                      ? `+${m.targetEvs * bonus}${isMixedMon ? " mix" : ""}`
                      : "Flee"}
                  </Text>
                  <Text className="text-micro text-ink-subtle" style={TABULAR}>
                    {m.rate}%
                  </Text>
                </View>
              );
            })}
          </View>
        </Card>
      </Pressable>
    </Link>
  );
}
