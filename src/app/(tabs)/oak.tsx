import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useColorScheme } from "nativewind";
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { ExpandReveal } from "@/components/motion";
import { OakSetupModal } from "@/components/oak/oak-setup-modal";
import { dexNumber } from "@/components/pokemon-row";
import { ScreenHeader } from "@/components/screen-header";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Divider,
  IconButton,
  SearchField,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import {
  formatOakSource,
  getOakGamePlan,
  type OakFamilyGroup,
  type OakPokemonEntry,
} from "@/db/oak-queries";
import { GAME_INFO } from "@/lib/games";
import { fossilOptions, starterOptions } from "@/lib/oak-challenge";
import { useCurrentGame } from "@/state/current-game";
import { useDexTracker } from "@/state/dex-tracker";
import { useOakChallenge } from "@/state/oak-challenge";
import { useColors } from "@/theme/theme";

type FilterMode = "all" | "missing" | "caught";

/**
 * Optional Professor Oak Challenge tab: badge-by-badge single-cartridge
 * Pokédex checklist derived from gen3.db for Ruby, Sapphire, Emerald,
 * FireRed, and LeafGreen.
 */
export default function OakChallengeScreen() {
  const db = useDb();
  const colors = useColors();
  const isDark = useColorScheme().colorScheme === "dark";
  const emeraldTint = isDark ? "#34D399" : "#059669";
  const amberTint = isDark ? "#FCD34D" : "#D97706";
  const { game } = useCurrentGame();
  const deferredGame = useDeferredValue(game);

  const {
    state: oakState,
    toggleCaught: toggleOakCaught,
    updateChoices,
    setSyncWithDex,
    setActiveSection,
    resetGame,
  } = useOakChallenge();
  const { caughtSetFor, toggleCaught: toggleDexCaught } = useDexTracker();

  const [filter, setFilter] = useState<FilterMode>("all");
  const deferredFilter = useDeferredValue(filter);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [guideOpen, setGuideOpen] = useState(true);
  const [setupOpen, setSetupOpen] = useState(false);
  const sectionScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pillLayouts = useRef<Record<string, { x: number; width: number }>>({});

  const progress = oakState[deferredGame];
  const plan = useMemo(
    () => getOakGamePlan(db, deferredGame, progress.choices),
    [db, deferredGame, progress.choices],
  );

  const caughtSet = useMemo<ReadonlySet<number>>(() => {
    if (progress.syncWithDex) return caughtSetFor(deferredGame);
    return new Set(progress.caught);
  }, [progress.syncWithDex, progress.caught, caughtSetFor, deferredGame]);

  const togglePokemon = (pokemonId: number) => {
    if (progress.syncWithDex) {
      toggleDexCaught(deferredGame, pokemonId);
    } else {
      toggleOakCaught(deferredGame, pokemonId);
    }
  };

  // Pick the saved section, or default to the first incomplete section.
  const activeSection = useMemo(() => {
    if (progress.activeSectionId) {
      const found = plan.sections.find(
        (s) => s.def.id === progress.activeSectionId,
      );
      if (found) return found;
    }
    const firstOpen = plan.sections.find((s) =>
      s.newIds.some((id) => !caughtSet.has(id)),
    );
    return firstOpen ?? plan.sections[0]!;
  }, [plan.sections, progress.activeSectionId, caughtSet]);

  const activeSectionId = activeSection.def.id;
  useEffect(() => {
    const rect = pillLayouts.current[activeSectionId];
    if (rect) {
      sectionScrollRef.current?.scrollTo({
        x: Math.max(0, rect.x - 16),
        animated: true,
      });
    }
  }, [activeSectionId]);

  const sectionStats = useMemo(
    () =>
      plan.sections.map((sec) => {
        let caught = 0;
        for (const id of sec.newIds) {
          if (caughtSet.has(id)) caught++;
        }
        return {
          id: sec.def.id,
          caught,
          total: sec.newIds.length,
          done: sec.newIds.length > 0 && caught === sec.newIds.length,
        };
      }),
    [plan.sections, caughtSet],
  );

  const totalCaught = useMemo(
    () => sectionStats.reduce((sum, s) => sum + s.caught, 0),
    [sectionStats],
  );

  const activeStats = sectionStats[activeSection.index]!;
  const sectionMissing = activeStats.total - activeStats.caught;
  const sectionPct =
    activeStats.total > 0 ? activeStats.caught / activeStats.total : 1;

  const visibleFamilies = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const digits = q.replace(/^#/, "");
    const padded = /^\d+$/.test(digits) ? `#${digits.padStart(3, "0")}` : null;

    const out: OakFamilyGroup[] = [];
    for (const fam of activeSection.families) {
      const entries = fam.entries.filter((entry) => {
        const isCaught = caughtSet.has(entry.id);
        if (deferredFilter === "missing" && isCaught) return false;
        if (deferredFilter === "caught" && !isCaught) return false;
        if (!q) return true;
        if (entry.name.toLowerCase().includes(q)) return true;
        if (padded && dexNumber(entry.id) === padded) return true;
        return formatOakSource(entry.source).toLowerCase().includes(q);
      });
      if (entries.length > 0) out.push({ rootId: fam.rootId, entries });
    }
    return out;
  }, [activeSection.families, caughtSet, deferredFilter, deferredQuery]);

  const nextSection = plan.sections[activeSection.index + 1] ?? null;
  const hasFeebas = activeSection.newIds.includes(349);
  const starters = starterOptions(deferredGame);
  const chosenStarter =
    starters.find((s) => s.value === progress.choices.starter) ?? starters[0]!;
  const fossils = fossilOptions(deferredGame);
  const chosenFossil =
    fossils.find((f) => f.value === progress.choices.fossil) ?? fossils[0]!;
  const isFirstSection = activeSection.def.id === "pre-badge-1";

  return (
    <View className="flex-1">
      <ScrollView
        contentContainerClassName="pb-12"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <ScreenHeader
          title="Oak Challenge"
          subtitle={`${GAME_INFO[deferredGame].name} · ${totalCaught} / ${plan.totalObtainable} caught${progress.syncWithDex ? " · Dex sync" : ""}`}
          actions={
            <>
              <GamePicker pill />
              <IconButton
                name={{
                  ios: "slider.horizontal.3",
                  android: "tune",
                  web: "tune",
                }}
                label="Oak Challenge run setup"
                onPress={() => setSetupOpen(true)}
              />
            </>
          }
        />

        <View className="gap-4 px-4 pt-1">
          {/* Horizontal milestone section stepper */}
          <ScrollView
            ref={sectionScrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {plan.sections.map((sec, idx) => {
              const st = sectionStats[idx]!;
              const selected = sec.def.id === activeSection.def.id;
              return (
                <Pressable
                  key={sec.def.id}
                  onLayout={(e) => {
                    pillLayouts.current[sec.def.id] = {
                      x: e.nativeEvent.layout.x,
                      width: e.nativeEvent.layout.width,
                    };
                  }}
                  onPress={() => setActiveSection(deferredGame, sec.def.id)}
                  role="tab"
                  aria-selected={selected}
                  className={`flex-row items-center gap-1.5 rounded-full px-3.5 py-2 active:opacity-75 ${
                    selected
                      ? "bg-accent"
                      : st.done
                        ? "bg-emerald-500/15"
                        : "bg-surface"
                  }`}
                >
                  {st.done && (
                    <SymbolView
                      name={{
                        ios: "checkmark.circle.fill",
                        android: "check_circle",
                        web: "check_circle",
                      }}
                      tintColor={selected ? colors["on-accent"] : emeraldTint}
                      size={14}
                    />
                  )}
                  <Text
                    className={`text-caption font-bold ${
                      selected
                        ? "text-on-accent"
                        : st.done
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-ink"
                    }`}
                  >
                    {sec.def.shortLabel}
                  </Text>
                  <Text
                    className={`text-micro font-semibold ${
                      selected
                        ? "text-on-accent/80"
                        : st.done
                          ? "text-emerald-700/80 dark:text-emerald-400/80"
                          : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                  >
                    {st.caught}/{st.total}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Inline Starter switcher on 0 Badges; compact Run Choices bar on later sections */}
          {isFirstSection ? (
            <Card className="gap-2.5 p-3.5">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-caption font-semibold uppercase tracking-wide text-ink-subtle">
                  Your Starter
                </Text>
                <Pressable
                  onPress={() => setSetupOpen(true)}
                  hitSlop={6}
                  className="flex-row items-center gap-0.5 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-accent">
                    All run choices
                  </Text>
                  <SymbolView
                    name={{
                      ios: "chevron.right",
                      android: "chevron_right",
                      web: "chevron_right",
                    }}
                    tintColor={colors.accent}
                    size={12}
                  />
                </Pressable>
              </View>
              <View className="flex-row gap-2">
                {starters.map((opt) => {
                  const active = progress.choices.starter === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() =>
                        updateChoices(deferredGame, { starter: opt.value })
                      }
                      role="radio"
                      aria-checked={active}
                      className={`items-center justify-center gap-1 rounded-tile px-1.5 py-2 active:opacity-75 ${
                        active ? "bg-accent/15" : "bg-sunken/70"
                      }`}
                      style={{
                        flex: 1,
                        flexBasis: 0,
                        borderWidth: active ? 1.5 : 0,
                        borderColor: active ? colors.accent : "transparent",
                      }}
                    >
                      <Sprite id={opt.id} size={34} game={deferredGame} />
                      <Text
                        className={`text-caption font-bold ${
                          active ? "text-accent" : "text-ink"
                        }`}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          ) : (
            <Pressable
              onPress={() => setSetupOpen(true)}
              className="flex-row items-center justify-between gap-2 rounded-tile bg-surface px-3 py-2 active:opacity-75"
            >
              <View className="flex-1 flex-row items-center gap-2">
                <Sprite id={chosenStarter.id} size={26} game={deferredGame} />
                <Text
                  className="flex-1 text-caption font-semibold text-ink"
                  numberOfLines={1}
                >
                  {chosenStarter.label} · {chosenFossil.label}
                </Text>
              </View>
              <View className="flex-row items-center gap-0.5">
                <Text className="text-caption font-semibold text-accent">
                  Edit
                </Text>
                <SymbolView
                  name={{
                    ios: "chevron.right",
                    android: "chevron_right",
                    web: "chevron_right",
                  }}
                  tintColor={colors.accent}
                  size={12}
                />
              </View>
            </Pressable>
          )}

          {/* Active section milestone card */}
          <Card className="gap-3 p-4">
            <View className="gap-0.5">
              <Text className="text-headline font-bold text-ink">
                {activeSection.def.title}
              </Text>
              <Text className="text-caption text-ink-muted">
                {activeSection.def.subtitle}
              </Text>
            </View>

            {/* Progress bar */}
            <View className="gap-1.5">
              <View className="h-2.5 overflow-hidden rounded-full bg-sunken">
                <View
                  className={`h-full rounded-full ${
                    activeStats.done ? "bg-emerald-500" : "bg-accent"
                  }`}
                  style={{ width: `${Math.round(sectionPct * 100)}%` }}
                />
              </View>
              <View className="flex-row items-center justify-between">
                <Text
                  className={`text-caption font-bold ${
                    activeStats.done
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-ink"
                  }`}
                  style={TABULAR}
                >
                  {activeStats.caught} / {activeStats.total} in section
                </Text>
                <Text
                  className="text-caption font-medium text-ink-subtle"
                  style={TABULAR}
                >
                  Dex target: {activeSection.cumulativeTotal}
                </Text>
              </View>
            </View>

            {/* Collapsible section guide, missables & tool shortcuts */}
            <View className="gap-2.5 pt-0.5">
              <Pressable
                onPress={() => setGuideOpen((o) => !o)}
                className="flex-row items-center justify-between rounded-tile bg-sunken/70 px-3 py-2 active:opacity-75"
              >
                <View className="flex-row items-center gap-2">
                  <SymbolView
                    name={{
                      ios: "lightbulb.fill",
                      android: "lightbulb",
                      web: "lightbulb",
                    }}
                    tintColor={colors.accent}
                    size={14}
                  />
                  <Text className="text-caption font-semibold text-ink">
                    Section guide &amp; tips
                  </Text>
                  {activeSection.missables.length > 0 && (
                    <View className="rounded-full bg-amber-500/20 px-2 py-0.5">
                      <Text className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                        {activeSection.missables.length} missable
                      </Text>
                    </View>
                  )}
                </View>
                <SymbolView
                  name={{
                    ios: guideOpen ? "chevron.up" : "chevron.down",
                    android: guideOpen ? "expand_less" : "expand_more",
                    web: guideOpen ? "expand_less" : "expand_more",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={16}
                />
              </Pressable>

              {guideOpen && (
                <ExpandReveal style={{ gap: 10 }}>
                  {activeSection.missables.length > 0 && (
                    <View className="gap-1.5 rounded-tile bg-amber-500/15 p-3">
                      <View className="flex-row flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <SymbolView
                          name={{
                            ios: "exclamationmark.triangle.fill",
                            android: "warning",
                            web: "warning",
                          }}
                          tintColor={amberTint}
                          size={14}
                        />
                        <Text className="text-caption font-bold text-amber-800 dark:text-amber-300">
                          Missable watch
                        </Text>
                      </View>
                      {activeSection.missables.map((m) => (
                        <Text
                          key={m.pokemonId}
                          className="text-caption text-ink"
                        >
                          <Text className="font-bold">{m.name}: </Text>
                          {m.note}
                        </Text>
                      ))}
                    </View>
                  )}

                  {activeSection.def.pickupTip && (
                    <Pressable
                      onPress={() => router.push("/pickup")}
                      className="flex-row items-center justify-between gap-2 rounded-tile bg-accent/15 px-3 py-2.5 active:opacity-75"
                    >
                      <Text className="flex-1 text-caption font-medium text-ink">
                        <Text className="font-bold text-accent">Pickup: </Text>
                        {activeSection.def.pickupTip}
                      </Text>
                      <SymbolView
                        name={{
                          ios: "chevron.right",
                          android: "chevron_right",
                          web: "chevron_right",
                        }}
                        tintColor={colors.accent}
                        size={14}
                      />
                    </Pressable>
                  )}

                  <View className="gap-1.5 px-0.5">
                    {activeSection.def.tips.map((tip, i) => (
                      <View key={i} className="flex-row gap-2">
                        <Text className="text-caption font-bold text-ink-subtle">
                          •
                        </Text>
                        <Text className="flex-1 text-caption text-ink-muted">
                          {tip}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {hasFeebas && (
                    <Pressable
                      onPress={() => router.push("/milotic")}
                      className="flex-row items-center justify-center gap-1.5 rounded-tile bg-sunken py-2 active:opacity-75"
                    >
                      <Text className="text-caption font-semibold text-accent">
                        Open Feebas → Milotic Pokéblock planner
                      </Text>
                      <SymbolView
                        name={{
                          ios: "chevron.right",
                          android: "chevron_right",
                          web: "chevron_right",
                        }}
                        tintColor={colors.accent}
                        size={13}
                      />
                    </Pressable>
                  )}
                </ExpandReveal>
              )}
            </View>
          </Card>

          {/* Filter & Search */}
          <View className="gap-2.5">
            <Segmented
              options={[
                { value: "all" as FilterMode, label: `All (${activeStats.total})` },
                {
                  value: "missing" as FilterMode,
                  label: `Missing (${sectionMissing})`,
                },
                {
                  value: "caught" as FilterMode,
                  label: `Caught (${activeStats.caught})`,
                },
              ]}
              value={filter}
              onChange={setFilter}
              fill
              small
            />
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Filter Pokémon, route, or method…"
              clearable
            />
          </View>

          {/* Compact completion banner on All/Caught when section is done */}
          {activeStats.done &&
            deferredFilter !== "missing" &&
            !deferredQuery.trim() && (
              <Card className="flex-row items-center justify-between gap-2.5 px-3.5 py-3">
                <View className="flex-1 flex-row items-center gap-2.5">
                  <View className="h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15">
                    <SymbolView
                      name={{
                        ios: "checkmark.seal.fill",
                        android: "verified",
                        web: "verified",
                      }}
                      tintColor={emeraldTint}
                      size={20}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-callout font-bold text-ink">
                      Section complete!
                    </Text>
                    <Text className="text-caption text-ink-muted">
                      All {activeStats.total} Pokémon checked off.
                    </Text>
                  </View>
                </View>
                {nextSection && (
                  <Pressable
                    onPress={() =>
                      setActiveSection(deferredGame, nextSection.def.id)
                    }
                    className="flex-row items-center gap-1 rounded-full bg-accent px-3 py-1.5 active:opacity-80"
                  >
                    <Text className="text-caption font-bold text-on-accent">
                      Next: {nextSection.def.shortLabel}
                    </Text>
                    <SymbolView
                      name={{
                        ios: "arrow.right",
                        android: "arrow_forward",
                        web: "arrow_forward",
                      }}
                      tintColor={colors["on-accent"]}
                      size={12}
                    />
                  </Pressable>
                )}
              </Card>
            )}

          {/* Section complete celebration banner */}
          {activeStats.done &&
          deferredFilter === "missing" &&
          !deferredQuery.trim() ? (
            <Card className="items-center gap-2.5 p-6">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15">
                <SymbolView
                  name={{
                    ios: "checkmark.seal.fill",
                    android: "verified",
                    web: "verified",
                  }}
                  tintColor={emeraldTint}
                  size={26}
                />
              </View>
              <Text className="text-headline font-bold text-ink">
                Section complete!
              </Text>
              <Text className="text-center text-caption text-ink-muted">
                All {activeStats.total} Pokémon for{" "}
                {activeSection.def.shortLabel} are checked off.
              </Text>
              {nextSection && (
                <Pressable
                  onPress={() =>
                    setActiveSection(deferredGame, nextSection.def.id)
                  }
                  className="mt-1 flex-row items-center gap-1.5 rounded-full bg-accent px-4 py-2 active:opacity-80"
                >
                  <Text className="text-caption font-bold text-on-accent">
                    Next: {nextSection.def.shortLabel}
                  </Text>
                  <SymbolView
                    name={{
                      ios: "arrow.right",
                      android: "arrow_forward",
                      web: "arrow_forward",
                    }}
                    tintColor={colors["on-accent"]}
                    size={13}
                  />
                </Pressable>
              )}
            </Card>
          ) : visibleFamilies.length === 0 ? (
            <Card className="items-center gap-1.5 p-6">
              <Text className="text-body font-semibold text-ink">
                No matching Pokémon
              </Text>
              <Text className="text-center text-caption text-ink-muted">
                {deferredQuery.trim()
                  ? `Nothing in ${activeSection.def.shortLabel} matches “${deferredQuery.trim()}”.`
                  : "No Pokémon in this filter yet."}
              </Text>
            </Card>
          ) : (
            <View className="gap-3">
              {visibleFamilies.map((fam) => (
                <Card key={fam.rootId} className="overflow-hidden">
                  {fam.entries.map((entry, idx) => (
                    <View key={entry.id}>
                      {idx > 0 && <Divider className="ml-14" />}
                      <OakPokemonRow
                        entry={entry}
                        game={deferredGame}
                        caught={caughtSet.has(entry.id)}
                        onToggle={() => togglePokemon(entry.id)}
                        onOpen={() =>
                          router.push({
                            pathname: "/pokemon/[id]",
                            params: { id: entry.id },
                          })
                        }
                      />
                    </View>
                  ))}
                </Card>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      <OakSetupModal
        visible={setupOpen}
        game={deferredGame}
        choices={progress.choices}
        syncWithDex={progress.syncWithDex}
        independentCount={progress.caught.length}
        onClose={() => setSetupOpen(false)}
        onUpdateChoices={(patch) => updateChoices(deferredGame, patch)}
        onSetSyncWithDex={(sync) => setSyncWithDex(deferredGame, sync)}
        onResetIndependent={() => resetGame(deferredGame)}
      />
    </View>
  );
}

function OakPokemonRow({
  entry,
  game,
  caught,
  onToggle,
  onOpen,
}: {
  entry: OakPokemonEntry;
  game: Parameters<typeof Sprite>[0]["game"];
  caught: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const colors = useColors();
  const isEvo = entry.source.kind === "evolve";
  return (
    <View className="flex-row items-center gap-2 px-3 py-2">
      {/* 1-tap checkbox */}
      <Pressable
        onPress={onToggle}
        hitSlop={8}
        role="checkbox"
        aria-checked={caught}
        aria-label={`Mark ${entry.name} ${caught ? "uncaught" : "caught"}`}
        className={`h-7 w-7 items-center justify-center rounded-full active:opacity-70 ${
          caught ? "bg-accent" : "bg-sunken/70"
        }`}
        style={
          caught
            ? undefined
            : { borderWidth: 1.5, borderColor: colors.line }
        }
      >
        {caught && (
          <SymbolView
            name={{ ios: "checkmark", android: "check", web: "check" }}
            tintColor={colors["on-accent"]}
            size={14}
          />
        )}
      </Pressable>

      {/* Main tappable row -> Pokémon detail page */}
      <Pressable
        onPress={onOpen}
        className="flex-1 flex-row items-center gap-2.5 py-0.5 active:opacity-70"
      >
        <View style={{ opacity: caught ? 0.65 : 1 }}>
          <Sprite id={entry.id} size={44} game={game} />
        </View>
        <View className="flex-1 gap-0.5">
          <View className="flex-row flex-wrap items-center gap-x-1.5 gap-y-0.5">
            {isEvo && (
              <Text className="text-caption font-bold text-ink-subtle">↳</Text>
            )}
            <Text
              className={`shrink text-body font-bold ${
                caught ? "text-ink-muted line-through" : "text-ink"
              }`}
              numberOfLines={1}
            >
              {entry.name}
            </Text>
            <Text
              className="text-micro font-medium text-ink-subtle"
              style={TABULAR}
            >
              {dexNumber(entry.id)}
            </Text>
            {entry.missableNote && (
              <View className="rounded-full bg-amber-500/20 px-1.5 py-0.5">
                <Text className="text-[10px] font-bold text-amber-800 dark:text-amber-300">
                  Missable
                </Text>
              </View>
            )}
          </View>
          <Text
            className="text-caption text-ink-muted"
            numberOfLines={2}
          >
            {formatOakSource(entry.source)}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <TypeDot type={entry.type1} size={14} />
          {entry.type2 && <TypeDot type={entry.type2} size={14} />}
        </View>
        <SymbolView
          name={{
            ios: "chevron.right",
            android: "chevron_right",
            web: "chevron_right",
          }}
          tintColor={colors["ink-subtle"]}
          size={14}
        />
      </Pressable>
    </View>
  );
}
