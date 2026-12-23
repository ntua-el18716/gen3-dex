import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  useCallback,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { DexPicker, type DexScope } from "@/components/dex-picker";
import { GamePicker } from "@/components/game-picker";
import { PokeballIcon } from "@/components/pokeball-mark";
import { PokedexFilterSheet } from "@/components/pokedex-filter-sheet";
import { PokemonCard } from "@/components/pokemon-card";
import { PokemonRow, ROW_HEIGHT } from "@/components/pokemon-row";
import { ScreenHeader } from "@/components/screen-header";
import { TypeFilterCircles } from "@/components/type-picker-modal";
import {
  Card,
  IconButton,
  SearchField,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import {
  getObtainablePokemonIds,
  listPokedexEntries,
  type PokedexEntryRow,
} from "@/db/queries";
import { dexProgress } from "@/lib/dex-tracker";
import { GAME_INFO } from "@/lib/games";
import {
  activeFilterCount,
  applyPokedexFilter,
  DEFAULT_POKEDEX_FILTER,
  SORT_OPTIONS,
  type PokedexFilter,
} from "@/lib/pokedex-filter";
import { titleCase } from "@/lib/pokemon-format";
import { useCurrentGame } from "@/state/current-game";
import { useDexTracker } from "@/state/dex-tracker";
import { useListLayout } from "@/state/list-layout";
import { useColors } from "@/theme/theme";

/** Content never gets wider than this, so big screens get margins. */
const MAX_WIDTH = 1200;
/** Below this width the list shows rows; above it, a grid of cards. */
const GRID_BREAKPOINT = 640;
const CARD_MIN_WIDTH = 176;
const GAP = 12;
const PADDING = 16;
const SHINY_GOLD = "#E2B33C";

type TrackerMode = "game" | "living";
type StatusFilter = "all" | "missing" | "caught" | "shiny";

const obtainableCache = new WeakMap<
  ReturnType<typeof useDb>,
  Map<string, PokedexEntryRow[]>
>();

function getCachedObtainable(
  db: ReturnType<typeof useDb>,
  game: Parameters<typeof getObtainablePokemonIds>[1],
  all: PokedexEntryRow[],
): PokedexEntryRow[] {
  let byGame = obtainableCache.get(db);
  if (!byGame) {
    byGame = new Map();
    obtainableCache.set(db, byGame);
  }
  const existing = byGame.get(game);
  if (existing) return existing;
  const ids = getObtainablePokemonIds(db, game);
  const list = all.filter((p) => ids.has(p.id));
  byGame.set(game, list);
  return list;
}

export default function PokedexScreen() {
  const db = useDb();
  const colors = useColors();
  const { game } = useCurrentGame();
  const {
    caughtSetFor,
    shinySetFor,
    livingCaught,
    livingShiny,
    toggleCaught,
    toggleShiny,
  } = useDexTracker();

  const listRef = useRef<FlatList<PokedexEntryRow>>(null);
  const all = useMemo(() => listPokedexEntries(db), [db]);
  const hoennList = useMemo(
    () =>
      all
        .filter((p) => p.hoennDexNumber !== null)
        .sort((a, b) => a.hoennDexNumber! - b.hoennDexNumber!),
    [all],
  );
  const kantoList = useMemo(() => all.filter((p) => p.id <= 151), [all]);

  const [query, setQuery] = useState("");
  const [showTracker, setShowTracker] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [mode, setMode] = useState<TrackerMode>("game");
  const [scope, setScope] = useState<DexScope>("national");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [filter, setFilter] = useState<PokedexFilter>(DEFAULT_POKEDEX_FILTER);
  const { layout } = useListLayout();

  // Defer list recomputation so game / picker / filter taps update immediately.
  const deferredGame = useDeferredValue(game);
  const deferredQuery = useDeferredValue(query);
  const deferredMode = useDeferredValue(mode);
  const deferredScope = useDeferredValue(scope);
  const deferredStatus = useDeferredValue(status);
  const deferredFilter = useDeferredValue(filter);

  const caughtSet = mode === "living" ? livingCaught : caughtSetFor(game);
  const shinySet = mode === "living" ? livingShiny : shinySetFor(game);

  const listCaughtSet =
    deferredMode === "living" ? livingCaught : caughtSetFor(deferredGame);
  const listShinySet =
    deferredMode === "living" ? livingShiny : shinySetFor(deferredGame);

  const listForScope = useCallback(
    (s: DexScope, g: typeof game) => {
      if (s === "hoenn") return hoennList;
      if (s === "kanto") return kantoList;
      if (s === "obtainable") return getCachedObtainable(db, g, all);
      return all;
    },
    [db, all, hoennList, kantoList],
  );

  // Progress reflects the active Pokédex immediately.
  const activeScoped = listForScope(scope, game);
  const progress = useMemo(
    () =>
      showTracker
        ? dexProgress(
            caughtSet,
            shinySet,
            activeScoped.map((p) => p.id),
          )
        : null,
    [showTracker, caughtSet, shinySet, activeScoped],
  );

  const listScoped = listForScope(deferredScope, deferredGame);
  const q = deferredQuery.trim().toLowerCase();
  const shown = useMemo(() => {
    const filtered = applyPokedexFilter(
      listScoped,
      deferredFilter,
      deferredScope,
    );
    return filtered.filter((p) => {
      if (deferredStatus === "caught" && !listCaughtSet.has(p.id)) return false;
      if (deferredStatus === "missing" && listCaughtSet.has(p.id)) return false;
      if (deferredStatus === "shiny" && !listShinySet.has(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        String(p.id) === q ||
        (deferredScope === "hoenn" && String(p.hoennDexNumber) === q)
      );
    });
  }, [
    listScoped,
    deferredFilter,
    deferredScope,
    deferredStatus,
    listCaughtSet,
    listShinySet,
    q,
  ]);

  const handleScopeChange = useCallback((next: DexScope) => {
    setScope(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const handleFilterChange = useCallback((next: PokedexFilter) => {
    setFilter(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const handleToggleCaught = useCallback(
    (id: number) => toggleCaught(game, id),
    [toggleCaught, game],
  );
  const handleToggleShiny = useCallback(
    (id: number) => toggleShiny(game, id),
    [toggleShiny, game],
  );

  // How many cards fit across, and how wide each one is.
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width, MAX_WIDTH);
  const columns =
    width < GRID_BREAKPOINT
      ? 1
      : Math.floor((contentWidth - 2 * PADDING + GAP) / (CARD_MIN_WIDTH + GAP));
  const cardWidth =
    (contentWidth - 2 * PADDING - (columns - 1) * GAP) / columns;

  const gameName = GAME_INFO[game].name;
  const filterCount = activeFilterCount(filter);
  const isCustomSort = filter.sort !== "number" || filter.sortDir !== "asc";
  const sortMeta = SORT_OPTIONS.find((o) => o.key === filter.sort)!;

  const toggleTrackerView = () => {
    setShowTracker((open) => {
      if (open) {
        setMode("game");
        setStatus("all");
      }
      return !open;
    });
  };

  const count =
    shown.length === listScoped.length
      ? `${listScoped.length} Pokémon`
      : `${shown.length} of ${listScoped.length}`;

  const dexCounts = useMemo<Record<DexScope, number>>(
    () => ({
      national: all.length,
      hoenn: hoennList.length,
      kanto: kantoList.length,
      obtainable: getCachedObtainable(db, deferredGame, all).length,
    }),
    [db, deferredGame, all, hoennList.length, kantoList.length],
  );

  const handleTypesChange = useCallback((types: PokedexFilter["types"]) => {
    setFilter((prev) => ({ ...prev, types }));
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const listHeader = useMemo(() => {
    if (!showTracker || !progress) return undefined;
    return (
      <View className="px-4 pb-3 pt-1">
        <Card className="gap-3 p-3.5">
          {/* Compact progress bar + game/living toggle */}
          <View className="gap-2">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-baseline gap-2">
                <Text
                  className="text-callout font-bold text-ink"
                  style={TABULAR}
                >
                  {progress.caught} / {progress.total}
                </Text>
                <Text
                  className="text-caption font-medium text-ink-subtle"
                  style={TABULAR}
                >
                  {progress.percent}%
                </Text>
                <View className="flex-row items-center gap-0.5">
                  <SymbolView
                    name={{
                      ios: "sparkles",
                      android: "auto_awesome",
                      web: "auto_awesome",
                    }}
                    tintColor={SHINY_GOLD}
                    size={13}
                  />
                  <Text
                    className="text-caption font-semibold text-ink-muted"
                    style={TABULAR}
                  >
                    {progress.shiny}
                  </Text>
                </View>
              </View>
              <Segmented
                options={[
                  {
                    value: "game" as TrackerMode,
                    label: GAME_INFO[game].short,
                  },
                  { value: "living" as TrackerMode, label: "All" },
                ]}
                value={mode}
                onChange={setMode}
                small
              />
            </View>
            <View className="h-1.5 overflow-hidden rounded-full bg-sunken">
              <View
                className="h-full rounded-full bg-accent"
                style={{
                  width: `${progress.total ? (progress.caught / progress.total) * 100 : 0}%`,
                }}
              />
            </View>
          </View>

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

          {mode === "living" && (
            <Text className="text-caption text-ink-subtle">
              Showing combined marks across all 5 games. Tapping marks updates{" "}
              {gameName}.
            </Text>
          )}
        </Card>
      </View>
    );
  }, [showTracker, progress, game, mode, status, gameName]);

  const renderItem = useCallback(
    ({ item }: { item: PokedexEntryRow }) => {
      const dexId =
        deferredScope === "hoenn" ? (item.hoennDexNumber ?? item.id) : item.id;
      const isCaught = showTracker && listCaughtSet.has(item.id);
      const isShiny = showTracker && listShinySet.has(item.id);
      return columns === 1 ? (
        <PokemonRow
          pokemon={item}
          layout={layout}
          name={item.name}
          number={dexId}
          speciesId={item.id}
          caught={isCaught}
          shiny={isShiny}
          onToggleCaught={showTracker ? handleToggleCaught : undefined}
          onToggleShiny={showTracker ? handleToggleShiny : undefined}
        />
      ) : (
        <PokemonCard
          pokemon={item}
          width={cardWidth}
          name={item.name}
          number={dexId}
          speciesId={item.id}
          caught={isCaught}
          shiny={isShiny}
          onToggleCaught={showTracker ? handleToggleCaught : undefined}
          onToggleShiny={showTracker ? handleToggleShiny : undefined}
        />
      );
    },
    [
      deferredScope,
      showTracker,
      listCaughtSet,
      listShinySet,
      columns,
      layout,
      cardWidth,
      handleToggleCaught,
      handleToggleShiny,
    ],
  );

  const nonTypeFilterCount = filterCount - filter.types.length;
  const getItemLayout =
    columns === 1 && !showTracker
      ? (_: ArrayLike<PokedexEntryRow> | null | undefined, index: number) => ({
          length: ROW_HEIGHT,
          offset: ROW_HEIGHT * index,
          index,
        })
      : undefined;

  return (
    <View className="flex-1">
      {/* Outside the list, so search stays in reach while scrolling. */}
      <View className="self-center" style={{ width: contentWidth }}>
        <ScreenHeader
          title="Pokédex"
          subtitle={`${count} in ${showTracker && mode === "living" ? "All games" : gameName}`}
          actions={
            <View className="flex-row gap-2">
              <Pressable
                onPress={toggleTrackerView}
                role="switch"
                aria-label="Caught and Shiny tracker view"
                aria-checked={showTracker}
                hitSlop={6}
                className={`h-10 w-10 items-center justify-center rounded-full active:opacity-60 ${
                  showTracker ? "bg-accent" : "bg-sunken"
                }`}
              >
                <PokeballIcon
                  size={20}
                  color={showTracker ? colors["on-accent"] : colors.ink}
                  filled={showTracker}
                />
              </Pressable>
              <Pressable
                onPress={() => setShowFilters(true)}
                role="button"
                aria-label={
                  filterCount > 0
                    ? `Filter and sort (${filterCount} active)`
                    : "Filter and sort"
                }
                hitSlop={6}
                className={`h-10 w-10 items-center justify-center rounded-full active:opacity-60 ${
                  filterCount > 0 ? "bg-accent" : "bg-sunken"
                }`}
              >
                <SymbolView
                  name={{
                    ios: "line.3.horizontal.decrease",
                    android: "tune",
                    web: "tune",
                  }}
                  tintColor={filterCount > 0 ? colors["on-accent"] : colors.ink}
                  size={20}
                />
              </Pressable>
              <IconButton
                name={{ ios: "book", android: "dictionary", web: "dictionary" }}
                label="Moves, abilities and items"
                onPress={() => router.push("/reference")}
              />
            </View>
          }
        >
          {/* Search + quick type circles, with tidy Game & Pokédex pickers below. */}
          <View
            className={columns > 1 ? "flex-row items-center gap-3" : "gap-2.5"}
          >
            <View
              className={`flex-row items-center gap-2 ${columns > 1 ? "flex-1" : ""}`}
            >
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Name or number"
                clearable
                className="flex-1"
              />
              <TypeFilterCircles
                types={filter.types}
                onChange={handleTypesChange}
              />
            </View>
            <View
              className={`flex-row items-center gap-2.5 ${columns > 1 ? "w-80" : ""}`}
            >
              <GamePicker compact className="flex-1" />
              <DexPicker
                value={scope}
                onChange={handleScopeChange}
                game={game}
                counts={dexCounts}
                className="flex-1"
              />
            </View>
          </View>

          {/* Removable chips for non-type filters / custom sort (types live in the strip below). */}
          {nonTypeFilterCount > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerClassName="flex-row items-center gap-1.5 pt-0.5"
            >
              {filter.generation !== null && (
                <ActiveChip
                  label={`Gen ${["", "I", "II", "III"][filter.generation]}`}
                  onRemove={() =>
                    handleFilterChange({ ...filter, generation: null })
                  }
                />
              )}
              {filter.fullyEvolvedOnly && (
                <ActiveChip
                  label="Fully evolved"
                  onRemove={() =>
                    handleFilterChange({ ...filter, fullyEvolvedOnly: false })
                  }
                />
              )}
              {filter.eggGroup !== null && (
                <ActiveChip
                  label={`Egg: ${titleCase(filter.eggGroup)}`}
                  onRemove={() =>
                    handleFilterChange({ ...filter, eggGroup: null })
                  }
                />
              )}
              {isCustomSort && (
                <ActiveChip
                  label={`${sortMeta.shortLabel} ${filter.sortDir === "asc" ? "↑" : "↓"}`}
                  onRemove={() =>
                    handleFilterChange({
                      ...filter,
                      sort: "number",
                      sortDir: "asc",
                    })
                  }
                />
              )}
              <Pressable
                onPress={() => handleFilterChange(DEFAULT_POKEDEX_FILTER)}
                hitSlop={4}
                className="px-2 py-1 active:opacity-60"
              >
                <Text className="text-caption font-semibold text-ink-subtle">
                  Clear
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </ScreenHeader>
      </View>

      <FlatList
        ref={listRef}
        // numColumns can't change on a mounted list, so remount when it does.
        key={columns}
        data={shown}
        numColumns={columns}
        keyExtractor={(p) => String(p.id)}
        ListHeaderComponent={listHeader}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        initialNumToRender={12}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={30}
        windowSize={5}
        removeClippedSubviews={Platform.OS === "android"}
        columnWrapperStyle={
          columns > 1 ? { gap: GAP, paddingHorizontal: PADDING } : undefined
        }
        contentContainerStyle={{
          width: contentWidth,
          alignSelf: "center",
          paddingTop: 4,
          paddingBottom: 24,
          gap: columns > 1 ? GAP : 0,
        }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          <Text className="p-8 text-center text-body text-ink-muted">
            {q
              ? `No Pokémon match “${query}”.`
              : filterCount > 0
                ? "No Pokémon match these filters."
                : deferredStatus === "shiny"
                  ? "No shiny Pokémon marked here yet."
                  : deferredStatus === "caught"
                    ? "No caught Pokémon marked here yet."
                    : deferredStatus === "missing"
                      ? "Every Pokémon in this view is caught!"
                      : "No matching Pokémon."}
          </Text>
        }
      />

      <PokedexFilterSheet
        visible={showFilters}
        onClose={() => setShowFilters(false)}
        filter={filter}
        onChange={handleFilterChange}
        matchCount={shown.length}
      />
    </View>
  );
}

function ActiveChip({
  label,
  backgroundColor,
  textColor,
  onRemove,
}: {
  label: string;
  backgroundColor?: string;
  textColor?: string;
  onRemove: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onRemove}
      hitSlop={4}
      className="flex-row items-center gap-1 rounded-full px-2.5 py-1 active:opacity-70"
      style={{ backgroundColor: backgroundColor ?? colors.surface }}
    >
      <Text
        className="text-caption font-semibold"
        style={{ color: textColor ?? colors.ink }}
      >
        {label}
      </Text>
      <SymbolView
        name={{ ios: "xmark", android: "close", web: "close" }}
        tintColor={textColor ?? colors["ink-subtle"]}
        size={11}
      />
    </Pressable>
  );
}
