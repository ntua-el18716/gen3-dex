import { Link, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { dexNumber } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Label,
  Pills,
  SearchField,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import {
  getObtainablePokemonIds,
  listDexTrackerEntries,
  type DexTrackerEntry,
} from "@/db/queries";
import { dexProgress } from "@/lib/dex-tracker";
import { GAME_INFO } from "@/lib/games";
import { useCurrentGame } from "@/state/current-game";
import { useDexTracker } from "@/state/dex-tracker";
import { useColors } from "@/theme/theme";

type TrackerMode = "game" | "living";
type DexScope = "national" | "hoenn" | "kanto" | "obtainable";
type StatusFilter = "all" | "missing" | "caught" | "shiny";

const SHINY_GOLD = "#E2B33C";

/**
 * Offline Caught & Shiny Pokédex tracker: per-game checklists or a combined
 * Gen 3 Living Dex across Ruby, Sapphire, Emerald, FireRed and LeafGreen.
 */
export default function TrackerScreen() {
  const db = useDb();
  const { game } = useCurrentGame();
  const {
    caughtSetFor,
    shinySetFor,
    livingCaught,
    livingShiny,
    toggleCaught,
    toggleShiny,
  } = useDexTracker();

  const [mode, setMode] = useState<TrackerMode>("game");
  const [scope, setScope] = useState<DexScope>("national");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");

  const all = useMemo(() => listDexTrackerEntries(db), [db]);
  const obtainable = useMemo(
    () => getObtainablePokemonIds(db, game),
    [db, game],
  );

  const caughtSet = mode === "living" ? livingCaught : caughtSetFor(game);
  const shinySet = mode === "living" ? livingShiny : shinySetFor(game);

  const scoped = useMemo(() => {
    if (scope === "hoenn") {
      return all
        .filter((p) => p.hoennDexNumber !== null)
        .sort((a, b) => a.hoennDexNumber! - b.hoennDexNumber!);
    }
    if (scope === "kanto") return all.filter((p) => p.id <= 151);
    if (scope === "obtainable") return all.filter((p) => obtainable.has(p.id));
    return all;
  }, [all, scope, obtainable]);

  const progress = useMemo(
    () =>
      dexProgress(
        caughtSet,
        shinySet,
        scoped.map((p) => p.id),
      ),
    [caughtSet, shinySet, scoped],
  );

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      scoped.filter((p) => {
        if (status === "caught" && !caughtSet.has(p.id)) return false;
        if (status === "missing" && caughtSet.has(p.id)) return false;
        if (status === "shiny" && !shinySet.has(p.id)) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          String(p.id) === q ||
          (scope === "hoenn" && String(p.hoennDexNumber) === q)
        );
      }),
    [scoped, status, caughtSet, shinySet, q, scope],
  );

  const gameName = GAME_INFO[game].name;
  const hoennCount = useMemo(
    () => all.filter((p) => p.hoennDexNumber !== null).length,
    [all],
  );

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: "Caught & Shiny" }} />
      <FlatList
        data={shown}
        keyExtractor={(p) => String(p.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="gap-3 pb-4 pt-2">
            <GamePicker />

            <Segmented
              options={[
                { value: "game" as TrackerMode, label: gameName },
                { value: "living" as TrackerMode, label: "All games (Living)" },
              ]}
              value={mode}
              onChange={setMode}
              fill
              small
            />

            {/* Progress summary */}
            <Card className="gap-3 p-4">
              <View className="gap-1.5">
                <View className="flex-row items-baseline justify-between">
                  <Label>Caught</Label>
                  <Text
                    className="text-callout font-bold text-ink"
                    style={TABULAR}
                  >
                    {progress.caught} / {progress.total}{" "}
                    <Text className="font-medium text-ink-subtle">
                      ({progress.percent}%)
                    </Text>
                  </Text>
                </View>
                <View className="h-2 overflow-hidden rounded-full bg-sunken">
                  <View
                    className="h-full rounded-full bg-accent"
                    style={{
                      width: `${progress.total ? (progress.caught / progress.total) * 100 : 0}%`,
                    }}
                  />
                </View>
              </View>

              <View className="gap-1.5">
                <View className="flex-row items-baseline justify-between">
                  <Label>Shiny</Label>
                  <Text
                    className="text-callout font-bold text-ink"
                    style={TABULAR}
                  >
                    {progress.shiny} / {progress.total}
                  </Text>
                </View>
                <View className="h-2 overflow-hidden rounded-full bg-sunken">
                  <View
                    className="h-full rounded-full"
                    style={{
                      backgroundColor: SHINY_GOLD,
                      width: `${progress.total ? (progress.shiny / progress.total) * 100 : 0}%`,
                    }}
                  />
                </View>
              </View>

              {mode === "living" && (
                <Text className="text-caption text-ink-subtle">
                  Showing combined progress across all 5 games. Tapping buttons
                  below updates {gameName}.
                </Text>
              )}
            </Card>

            <Pills
              options={[
                {
                  value: "national" as DexScope,
                  label: `National (${all.length})`,
                },
                { value: "hoenn" as DexScope, label: `Hoenn (${hoennCount})` },
                { value: "kanto" as DexScope, label: "Kanto (151)" },
                {
                  value: "obtainable" as DexScope,
                  label: `In ${gameName} (${obtainable.size})`,
                },
              ]}
              value={scope}
              onChange={setScope}
            />

            <Segmented
              options={[
                { value: "all" as StatusFilter, label: "All" },
                { value: "missing" as StatusFilter, label: "Missing" },
                { value: "caught" as StatusFilter, label: "Caught" },
                { value: "shiny" as StatusFilter, label: "Shiny" },
              ]}
              value={status}
              onChange={setStatus}
              fill
              small
            />

            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Name or number"
              clearable
            />
          </View>
        }
        renderItem={({ item, index }) => (
          <TrackerRow
            entry={item}
            dexId={
              scope === "hoenn" ? (item.hoennDexNumber ?? item.id) : item.id
            }
            caught={caughtSet.has(item.id)}
            shiny={shinySet.has(item.id)}
            onToggleCaught={() => toggleCaught(game, item.id)}
            onToggleShiny={() => toggleShiny(game, item.id)}
            first={index === 0}
            last={index === shown.length - 1}
          />
        )}
        ListEmptyComponent={
          <Text className="p-8 text-center text-body text-ink-muted">
            {status === "shiny"
              ? "No shiny Pokémon marked here yet."
              : status === "caught"
                ? "No caught Pokémon marked here yet."
                : status === "missing"
                  ? "Every Pokémon in this view is caught!"
                  : "No matching Pokémon."}
          </Text>
        }
      />
    </View>
  );
}

function TrackerRow({
  entry,
  dexId,
  caught,
  shiny,
  onToggleCaught,
  onToggleShiny,
  first,
  last,
}: {
  entry: DexTrackerEntry;
  dexId: number;
  caught: boolean;
  shiny: boolean;
  onToggleCaught: () => void;
  onToggleShiny: () => void;
  first: boolean;
  last: boolean;
}) {
  const colors = useColors();
  return (
    <View
      className={`flex-row items-center gap-2 bg-surface py-1.5 pl-2 pr-3 ${
        first ? "rounded-t-card pt-2" : ""
      } ${last ? "rounded-b-card pb-2" : "border-b border-line"}`}
    >
      <Link
        href={{ pathname: "/pokemon/[id]", params: { id: entry.id } }}
        asChild
      >
        <Pressable className="flex-1 flex-row items-center gap-2.5 active:opacity-70">
          <Sprite id={entry.id} size={44} shiny={shiny} />
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-baseline gap-1.5">
              <Text
                className="text-caption font-semibold text-ink-subtle"
                style={TABULAR}
              >
                {dexNumber(dexId)}
              </Text>
              <Text
                className="shrink text-body font-semibold text-ink"
                numberOfLines={1}
              >
                {entry.name}
              </Text>
            </View>
            <View className="flex-row items-center gap-1">
              <TypeDot type={entry.type1} size={14} />
              {entry.type2 && <TypeDot type={entry.type2} size={14} />}
            </View>
          </View>
        </Pressable>
      </Link>

      <Pressable
        onPress={onToggleCaught}
        role="checkbox"
        aria-checked={caught}
        aria-label={`Mark ${entry.name} caught`}
        hitSlop={4}
        className={`h-9 w-9 items-center justify-center rounded-full active:opacity-60 ${
          caught ? "bg-accent" : "bg-sunken"
        }`}
      >
        <SymbolView
          name={{
            ios: "checkmark",
            android: "check",
            web: "check",
          }}
          tintColor={caught ? colors["on-accent"] : colors["ink-subtle"]}
          size={18}
        />
      </Pressable>

      <Pressable
        onPress={onToggleShiny}
        role="checkbox"
        aria-checked={shiny}
        aria-label={`Mark ${entry.name} shiny`}
        hitSlop={4}
        className="h-9 w-9 items-center justify-center rounded-full active:opacity-60"
        style={{ backgroundColor: shiny ? SHINY_GOLD : colors.sunken }}
      >
        <SymbolView
          name={{
            ios: "sparkles",
            android: "auto_awesome",
            web: "auto_awesome",
          }}
          tintColor={shiny ? "#FFFFFF" : colors["ink-subtle"]}
          size={18}
        />
      </Pressable>
    </View>
  );
}
