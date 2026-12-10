import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { PokeballIcon } from "@/components/pokeball-mark";
import { Sprite } from "@/components/sprite";
import { Card, Divider, TABULAR } from "@/components/ui";
import { useDb } from "@/db";
import { listSpecies } from "@/db/team-queries";
import { spriteColors } from "@/generated/sprite-colors";
import { facilityInfo } from "@/lib/frontier-facilities";
import { purposeLabel } from "@/lib/team-labels";
import {
  FRONTIER_PARTY_SIZE,
  isFrontier,
  MAX_TEAM_SIZE,
  teamIssues,
  type Team,
} from "@/lib/teams";
import { GAME_ACCENTS, hexToRgb, mix, vivid } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

import { PurposeIcon } from "./purpose-icon";

const SPRITE = 58;

const speciesNameCache = new WeakMap<
  ReturnType<typeof useDb>,
  Map<number, string>
>();

function getSpeciesNames(db: ReturnType<typeof useDb>): Map<number, string> {
  const existing = speciesNameCache.get(db);
  if (existing) return existing;
  const map = new Map(listSpecies(db).map((s) => [s.id, s.name]));
  speciesNameCache.set(db, map);
  return map;
}

/**
 * A team summary card: tinted header with purpose badge, title, slot count,
 * and a sleek 3-column roster grid of softly tinted Pokémon tiles.
 */
export function TeamCard({
  team,
  selected = false,
  onLongPress,
  onPressOverride,
}: {
  team: Team;
  selected?: boolean;
  onLongPress?: () => void;
  onPressOverride?: () => void;
}) {
  const db = useDb();
  const colors = useColors();
  const { surface } = usePalette();
  const speciesNames = getSpeciesNames(db);
  const blocked = team.members.length > 0 && teamIssues(team).length > 0;
  const totalSlots =
    isFrontier(team.purpose) && team.members.length <= FRONTIER_PARTY_SIZE
      ? FRONTIER_PARTY_SIZE
      : MAX_TEAM_SIZE;
  const rows =
    totalSlots > 3
      ? [
          [0, 1, 2],
          [3, 4, 5],
        ]
      : [[0, 1, 2]];

  const facility =
    isFrontier(team.purpose) && team.purpose !== "frontier"
      ? facilityInfo(team.purpose)
      : undefined;
  const accentRgb = facility
    ? hexToRgb(facility.color)
    : GAME_ACCENTS.light[team.game];
  const headerGradient = [
    mix(accentRgb, surface, 0.14),
    mix(accentRgb, surface, 0.02),
  ] as const;

  const trimmedNote = team.note.trim();

  const cardBody = (
    <Card
      className={`overflow-hidden ${selected ? "border-2 border-accent" : ""}`}
    >
          {/* Header */}
          <View className="overflow-hidden px-3.5 py-3">
            <LinearGradient
              colors={headerGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.8 }}
              style={{ position: "absolute", inset: 0 }}
            />
            <View className="flex-row items-center gap-3">
              <PurposeIcon purpose={team.purpose} game={team.game} size={38} />
              <View className="flex-1 gap-0.5">
                <Text
                  className="text-body font-bold tracking-tight text-ink"
                  numberOfLines={1}
                >
                  {team.name || "Untitled team"}
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <Text
                    className="shrink text-caption font-medium text-ink-muted"
                    numberOfLines={1}
                  >
                    {purposeLabel(team)}
                  </Text>
                  {blocked && (
                    <View className="flex-row items-center gap-0.5 rounded-full bg-amber-500/15 px-1.5 py-0.5">
                      <SymbolView
                        name={{
                          ios: "exclamationmark.triangle.fill",
                          android: "warning",
                          web: "warning",
                        }}
                        tintColor="#D97706"
                        size={10}
                      />
                      <Text className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                        Rules
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              <View className="flex-row items-center gap-1.5">
                <View className="rounded-full bg-surface/85 px-2.5 py-1">
                  <Text
                    className="text-caption font-bold text-ink-muted"
                    style={TABULAR}
                  >
                    {team.members.length}/{totalSlots}
                  </Text>
                </View>
                <SymbolView
                  name={{
                    ios: "chevron.right",
                    android: "chevron_right",
                    web: "chevron_right",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={16}
                />
              </View>
            </View>
          </View>

          <Divider />

          {/* Roster grid */}
          {team.members.length === 0 ? (
            <View className="p-3">
              <View className="flex-row items-center justify-center gap-2 rounded-tile border border-dashed border-line py-4">
                <SymbolView
                  name={{
                    ios: "plus.circle",
                    android: "add_circle_outline",
                    web: "add_circle_outline",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={16}
                />
                <Text className="text-callout font-medium text-ink-subtle">
                  No Pokémon yet · Tap to add
                </Text>
              </View>
            </View>
          ) : (
            <View className="gap-2.5 p-3">
              {rows.map((row, rowIndex) => (
                <View key={rowIndex} className="flex-row gap-2">
                  {row.map((i) => {
                    const member = team.members[i];
                    const own = member && spriteColors[member.pokemonId];
                    const name = member
                      ? (speciesNames.get(member.pokemonId) ??
                        `#${member.pokemonId}`)
                      : null;
                    const tileBg = member
                      ? own
                        ? mix(vivid(hexToRgb(own[0])), surface, 0.14)
                        : colors.sunken
                      : undefined;
                    return (
                      <View
                        key={i}
                        className={`min-h-[108px] flex-1 items-center justify-center rounded-tile px-1.5 py-2 ${
                          member ? "" : "bg-sunken/45"
                        }`}
                        style={tileBg ? { backgroundColor: tileBg } : undefined}
                      >
                        {member ? (
                          <>
                            <View className="self-end rounded-md bg-surface/85 px-1.5 py-0.5">
                              <Text
                                className="text-[10px] font-bold text-ink-muted"
                                style={TABULAR}
                              >
                                Lv. {member.level}
                              </Text>
                            </View>
                            <Sprite
                              id={member.pokemonId}
                              size={SPRITE}
                              game={team.game}
                            />
                            <Text
                              className="mt-0.5 text-center text-[11px] font-semibold text-ink"
                              numberOfLines={1}
                            >
                              {name}
                            </Text>
                          </>
                        ) : (
                          <View style={{ opacity: 0.2 }}>
                            <PokeballIcon
                              size={22}
                              color={colors["ink-subtle"]}
                            />
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          )}

          {trimmedNote.length > 0 && (
            <>
              <Divider />
              <View className="px-3.5 py-2">
                <Text className="text-caption text-ink-muted" numberOfLines={1}>
                  {trimmedNote}
                </Text>
              </View>
            </>
          )}
        </Card>
  );

  return (
    <Pressable
      onPress={
        onPressOverride ??
        (() =>
          router.push({ pathname: "/teams/[id]", params: { id: team.id } }))
      }
      onLongPress={onLongPress}
      delayLongPress={450}
      className="active:opacity-80"
    >
      {cardBody}
    </Pressable>
  );
}
