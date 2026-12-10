import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useColorScheme } from "nativewind";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { EncounterModal } from "@/components/nuzlocke/encounter-modal";
import { HallOfFameModal } from "@/components/nuzlocke/hall-of-fame-modal";
import { MonActionModal } from "@/components/nuzlocke/mon-action-modal";
import { NuzlockeRouteMap } from "@/components/nuzlocke/route-map";
import { RunModal } from "@/components/nuzlocke/run-modal";
import { ScreenHeader } from "@/components/screen-header";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Divider,
  IconButton,
  SearchField,
  SectionTitle,
  Segmented,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import {
  getBossLevelCaps,
  getEvolutionGraph,
  getLevelCaps,
  getNuzlockeLocations,
  type NuzlockeLocation,
} from "@/db/nuzlocke-queries";
import { listPokemon } from "@/db/queries";
import { listSpecies } from "@/db/team-queries";
import { GAME_INFO } from "@/lib/games";
import {
  boxedMembers,
  caughtFamilyIds,
  deadMembers,
  MAX_PARTY_SIZE,
  partyMembers,
  routeDupeBreakdown,
  type EncounterPlacement,
  type NuzlockeEncounter,
} from "@/lib/nuzlocke";
import { titleCase } from "@/lib/pokemon-format";
import { newMember } from "@/lib/teams";
import { typeEffectiveness } from "@/lib/type-matchups";
import { useCurrentGame } from "@/state/current-game";
import { useNuzlocke } from "@/state/nuzlocke";
import { useTeams } from "@/state/teams";
import { hexToRgb, mix, typeColor } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

type NuzlockeTab = "squad" | "routes" | "graveyard";
type RouteFilter = "all" | "open" | "fresh" | "logged";
type RouteView = "list" | "map";
type CapsView = "gyms" | "bosses";
type UndoToast = {
  runId: string;
  locationId: number;
  previousPlacement: EncounterPlacement;
  previousCauseOfDeath?: string;
  message: string;
};

/** 5th tab: Gen 3 Nuzlocke companion (can be hidden in Settings). */
export default function NuzlockeScreen() {
  const db = useDb();
  const colors = useColors();
  const scheme = useColorScheme().colorScheme === "dark" ? "dark" : "light";
  const { surface, accent: accentRgb } = usePalette();
  const { game: currentGame, setGame } = useCurrentGame();
  const { addTeams } = useTeams();
  const {
    runs,
    activeRun,
    selectRun,
    startRun,
    deleteRun,
    setBadges,
    saveEncounter,
    clearEncounter,
    moveEncounter,
    swapEncounters,
    evolveMon,
    inductRun,
  } = useNuzlocke();

  const [tab, setTab] = useState<NuzlockeTab>("squad");
  const [routeView, setRouteView] = useState<RouteView>("list");
  const [routeFilter, setRouteFilter] = useState<RouteFilter>("all");
  const [routeQuery, setRouteQuery] = useState("");
  const deferredRouteQuery = useDeferredValue(routeQuery);
  const [showAllCaps, setShowAllCaps] = useState(false);
  const [capsView, setCapsView] = useState<CapsView>("gyms");
  /** Location ID of a boxed mon currently choosing a party slot to swap with. */
  const [swappingBoxLocId, setSwappingBoxLocId] = useState<number | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToast | null>(null);

  useEffect(() => {
    if (!undoToast) return;
    const timer = setTimeout(() => setUndoToast(null), 5000);
    return () => clearTimeout(timer);
  }, [undoToast]);

  const [runModalOpen, setRunModalOpen] = useState(false);
  const [runModalTab, setRunModalTab] = useState<"runs" | "new">("runs");
  const [hofOpen, setHofOpen] = useState(false);
  const [editingLocation, setEditingLocation] =
    useState<NuzlockeLocation | null>(null);
  const [selectedMon, setSelectedMon] = useState<NuzlockeEncounter | null>(
    null,
  );

  const allPokemon = useMemo(() => listPokemon(db), [db]);
  const pokemonById = useMemo(
    () => new Map(allPokemon.map((p) => [p.id, p])),
    [allPokemon],
  );
  const { familyOf, evolutionsOf } = useMemo(() => getEvolutionGraph(db), [db]);

  const runGame = activeRun?.game ?? currentGame;
  const chart = useMemo(() => getTypeChart(db), [db]);
  const locations = useMemo(
    () => getNuzlockeLocations(db, runGame),
    [db, runGame],
  );
  const levelCaps = useMemo(() => getLevelCaps(db, runGame), [db, runGame]);
  const bossCaps = useMemo(() => getBossLevelCaps(db, runGame), [db, runGame]);

  const encounterByLoc = useMemo(
    () => new Map((activeRun?.encounters ?? []).map((e) => [e.locationId, e])),
    [activeRun],
  );

  const party = useMemo(
    () => (activeRun ? partyMembers(activeRun) : []),
    [activeRun],
  );
  const box = useMemo(
    () => (activeRun ? boxedMembers(activeRun) : []),
    [activeRun],
  );
  const dead = useMemo(
    () => (activeRun ? deadMembers(activeRun) : []),
    [activeRun],
  );

  const runCaughtFamilies = useMemo(
    () =>
      activeRun ? caughtFamilyIds(activeRun, familyOf) : new Set<number>(),
    [activeRun, familyOf],
  );

  const caughtFamilies = useMemo(
    () =>
      activeRun
        ? caughtFamilyIds(activeRun, familyOf, editingLocation?.id)
        : new Set<number>(),
    [activeRun, familyOf, editingLocation?.id],
  );

  const freshRouteCount = useMemo(
    () =>
      locations.filter((loc) => {
        if (encounterByLoc.has(loc.id)) return false;
        if (!activeRun?.rules.dupesClause) return true;
        return !routeDupeBreakdown(loc.pokemonIds, runCaughtFamilies, familyOf)
          .allDupes;
      }).length,
    [
      locations,
      encounterByLoc,
      activeRun?.rules.dupesClause,
      runCaughtFamilies,
      familyOf,
    ],
  );

  const dupesClause = activeRun?.rules.dupesClause ?? false;
  const showFreshFilter = dupesClause && runCaughtFamilies.size > 0;
  const effectiveRouteFilter: RouteFilter =
    routeFilter === "fresh" && !showFreshFilter ? "all" : routeFilter;

  const filteredLocations = useMemo(() => {
    const q = deferredRouteQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      const hasEnc = encounterByLoc.has(loc.id);
      if (effectiveRouteFilter === "open" && hasEnc) return false;
      if (effectiveRouteFilter === "logged" && !hasEnc) return false;
      if (effectiveRouteFilter === "fresh") {
        if (hasEnc) return false;
        if (
          dupesClause &&
          routeDupeBreakdown(loc.pokemonIds, runCaughtFamilies, familyOf)
            .allDupes
        ) {
          return false;
        }
      }
      if (!q) return true;
      return loc.name.toLowerCase().includes(q);
    });
  }, [
    locations,
    encounterByLoc,
    effectiveRouteFilter,
    deferredRouteQuery,
    dupesClause,
    runCaughtFamilies,
    familyOf,
  ]);

  const openRouteCount = locations.length - encounterByLoc.size;

  const openRunModal = (initial: "runs" | "new") => {
    setRunModalTab(initial);
    setRunModalOpen(true);
  };

  if (!activeRun) {
    return (
      <ScrollView contentContainerClassName="pb-12">
        <ScreenHeader title="Nuzlocke" subtitle="Gen 3 challenge run tracker" />
        <View className="px-4 pt-2">
          <Card className="items-center gap-4 p-6">
            <View className="h-16 w-16 items-center justify-center rounded-full bg-sunken">
              <SymbolView
                name={{ ios: "shield.fill", android: "shield", web: "shield" }}
                tintColor={colors.accent}
                size={32}
              />
            </View>
            <View className="items-center gap-1.5">
              <Text className="text-title font-bold text-ink">
                Start a Nuzlocke Run
              </Text>
              <Text className="text-center text-callout text-ink-muted">
                Track one encounter per route with real Gen 3 wild tables, Dupes
                Clause, exact Gym &amp; League level caps, Party/Box/Graveyard,
                and multiple runs.
              </Text>
            </View>
            <Pressable
              onPress={() => openRunModal("new")}
              className="h-12 w-full items-center justify-center rounded-tile bg-accent active:opacity-80"
            >
              <Text className="text-body font-bold text-on-accent">
                New Nuzlocke Run
              </Text>
            </Pressable>
          </Card>
        </View>

        <RunModal
          visible={runModalOpen}
          initialTab={runModalTab}
          defaultGame={currentGame}
          runs={runs}
          activeRunId={null}
          onClose={() => setRunModalOpen(false)}
          onSelectRun={selectRun}
          onCreateRun={startRun}
          onDeleteRun={deleteRun}
        />
      </ScrollView>
    );
  }

  const nextCap = levelCaps[activeRun.badges] ?? null;
  const badgeProgressLabel =
    activeRun.badges < 8
      ? `${activeRun.badges} / 8`
      : activeRun.badges === 8
        ? "E4"
        : activeRun.badges === 9
          ? "Champ"
          : "Won";

  const selectedSpecies =
    selectedMon?.pokemonId !== null && selectedMon?.pokemonId !== undefined
      ? (pokemonById.get(selectedMon.pokemonId) ?? null)
      : null;

  const openInLeague = (bossKey?: string) => {
    setGame(activeRun.game);
    if (bossKey) {
      router.push({
        pathname: "/league",
        params: { boss: bossKey, t: String(Date.now()) },
      });
    } else {
      router.push("/league");
    }
  };

  const openHallOfFame = () => {
    if (!activeRun.hallOfFame) {
      inductRun(activeRun.id);
    }
    setHofOpen(true);
  };

  const quickMove = (
    enc: NuzlockeEncounter,
    nextPlacement: EncounterPlacement,
    displayName: string,
  ) => {
    const prev = enc.placement;
    const prevCause = enc.causeOfDeath;
    moveEncounter(activeRun.id, enc.locationId, nextPlacement);
    const dest =
      nextPlacement === "party"
        ? "Party"
        : nextPlacement === "box"
          ? prev === "dead"
            ? "PC Box (revived)"
            : "PC Box"
          : "Graveyard";
    setUndoToast({
      runId: activeRun.id,
      locationId: enc.locationId,
      previousPlacement: prev,
      previousCauseOfDeath: prevCause,
      message: `${displayName} → ${dest}`,
    });
  };

  const runWon =
    activeRun.badges >= levelCaps.length || Boolean(activeRun.hallOfFame);

  const exportPartyToTeams = () => {
    if (party.length === 0) return;
    const speciesMap = new Map(listSpecies(db).map((s) => [s.id, s]));
    const level = nextCap?.levelCap ?? 50;
    const members = party
      .map((enc) => enc.pokemonId)
      .filter((id): id is number => id !== null)
      .map((id) => newMember(id, speciesMap.get(id)?.ability1Id ?? 1, level));
    if (members.length === 0) return;
    const [teamId] = addTeams([
      {
        name: `${activeRun.name} Party`,
        game: activeRun.game,
        purpose: "walkthrough",
        levelMode: "50",
        note: `Copied from Nuzlocke (${badgeProgressLabel})`,
        members,
      },
    ]);
    if (teamId) {
      router.push({ pathname: "/teams/[id]", params: { id: teamId } });
    }
  };

  return (
    <View className="flex-1">
      <ScrollView
        contentContainerClassName="pb-12"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        <ScreenHeader
          title="Nuzlocke"
          subtitle={`${activeRun.name} · ${GAME_INFO[activeRun.game].name}`}
          actions={
            <>
              {activeRun.hallOfFame && (
                <IconButton
                  name={{
                    ios: "crown.fill",
                    android: "workspace_premium",
                    web: "workspace_premium",
                  }}
                  label="Open Hall of Fame"
                  onPress={() => setHofOpen(true)}
                />
              )}
              <IconButton
                name={{
                  ios: "rectangle.stack",
                  android: "layers",
                  web: "layers",
                }}
                label="Switch or start Nuzlocke run"
                onPress={() => openRunModal("runs")}
              />
            </>
          }
        />

        <View className="gap-4 px-4 pt-1">
          {/* Badge progress & level cap summary card */}
          <Card className="gap-3.5 p-4">
            <View className="gap-2.5">
              <View className="flex-row items-center justify-between gap-2">
                <Pressable
                  onPress={
                    nextCap ? () => openInLeague(nextCap.bossKey) : openHallOfFame
                  }
                  aria-label={
                    nextCap
                      ? `Open ${nextCap.leaderName} in League tab`
                      : "Open Hall of Fame"
                  }
                  className="flex-1 gap-0.5 active:opacity-70"
                >
                  <Text className="text-caption font-semibold uppercase tracking-wide text-ink-subtle">
                    {nextCap
                      ? activeRun.rules.hardcore
                        ? `Next Level Cap · ${nextCap.label}`
                        : `Next Gym · ${nextCap.label}`
                      : "Run Complete"}
                  </Text>
                  {nextCap ? (
                    <View className="flex-row flex-wrap items-center gap-x-2 gap-y-0.5">
                      <Text
                        className="text-title font-bold text-ink"
                        style={TABULAR}
                      >
                        Lv. {nextCap.levelCap}
                      </Text>
                      <View className="flex-row items-center gap-1.5">
                        {nextCap.type && (
                          <TypeDot type={nextCap.type} size={18} />
                        )}
                        <Text
                          className="text-callout font-semibold text-accent"
                          numberOfLines={1}
                        >
                          {nextCap.leaderName}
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
                      </View>
                    </View>
                  ) : (
                      <View className="flex-row items-center gap-1.5">
                        <SymbolView
                          name={{
                            ios: "crown.fill",
                            android: "workspace_premium",
                            web: "workspace_premium",
                          }}
                          tintColor={scheme === "dark" ? "#FCD34D" : "#B45309"}
                          size={18}
                        />
                        <Text className="text-title font-bold text-amber-700 dark:text-amber-300">
                          Hall of Fame!
                        </Text>
                      </View>
                    )}
                  </Pressable>

                  {/* Badge progression stepper */}
                  <View className="flex-row items-center gap-1 rounded-tile bg-sunken p-1">
                    <Pressable
                      onPress={() =>
                        setBadges(activeRun.id, activeRun.badges - 1)
                      }
                      disabled={activeRun.badges <= 0}
                      hitSlop={6}
                      aria-label="Previous badge"
                      className="h-8 w-8 items-center justify-center rounded-lg active:opacity-60"
                      style={{ opacity: activeRun.badges <= 0 ? 0.35 : 1 }}
                    >
                      <SymbolView
                        name={{
                          ios: "minus",
                          android: "remove",
                          web: "remove",
                        }}
                        tintColor={colors.ink}
                        size={16}
                      />
                    </Pressable>
                    <Text
                      className="min-w-[44px] text-center text-caption font-bold text-ink"
                      style={TABULAR}
                    >
                      {badgeProgressLabel}
                    </Text>
                    <Pressable
                      onPress={() =>
                        setBadges(activeRun.id, activeRun.badges + 1)
                      }
                      disabled={activeRun.badges >= levelCaps.length}
                      hitSlop={6}
                      aria-label="Next badge"
                      className="h-8 w-8 items-center justify-center rounded-lg active:opacity-60"
                      style={{
                        opacity:
                          activeRun.badges >= levelCaps.length ? 0.35 : 1,
                      }}
                    >
                      <SymbolView
                        name={{ ios: "plus", android: "add", web: "add" }}
                        tintColor={colors.ink}
                        size={16}
                      />
                    </Pressable>
                  </View>
                </View>

                {/* Visual milestone progress track (8 Gyms + E4 + Champion) */}
                <View className="flex-row gap-1">
                  {levelCaps.map((cap, idx) => {
                    const cleared = idx < activeRun.badges;
                    const current = idx === activeRun.badges;
                    const isChamp = idx === levelCaps.length - 1;
                    return (
                      <View
                        key={cap.label}
                        className="h-1.5 flex-1 rounded-full"
                        style={{
                          backgroundColor: cleared
                            ? isChamp
                              ? "#E2B33C"
                              : colors.accent
                            : current
                              ? mix(accentRgb, surface, 0.4)
                              : colors.sunken,
                        }}
                      />
                    );
                  })}
                </View>

                {/* Next boss type readiness summary against active party */}
                {nextCap?.type &&
                  party.length > 0 &&
                  (() => {
                    const bossType = nextCap.type;
                    const weakNames: string[] = [];
                    let resistCount = 0;
                    for (const enc of party) {
                      const sp = enc.pokemonId
                        ? pokemonById.get(enc.pokemonId)
                        : undefined;
                      if (!sp) continue;
                      const m = typeEffectiveness(
                        bossType,
                        sp.type1,
                        sp.type2,
                        chart,
                      );
                      if (m > 1) weakNames.push(enc.nickname || sp.name);
                      else if (m < 1) resistCount += 1;
                    }
                    const boxResists =
                      resistCount === 0
                        ? box
                            .map((enc) => {
                              const sp = enc.pokemonId
                                ? pokemonById.get(enc.pokemonId)
                                : undefined;
                              if (!sp) return null;
                              const m = typeEffectiveness(
                                bossType,
                                sp.type1,
                                sp.type2,
                                chart,
                              );
                              return m < 1 ? enc.nickname || sp.name : null;
                            })
                            .filter((n): n is string => n !== null)
                            .slice(0, 3)
                        : [];
                    return (
                      <View className="gap-0.5 rounded-tile bg-sunken/70 px-3 py-2">
                        <Text className="text-caption text-ink-muted">
                          <Text className="font-semibold text-ink">
                            vs {titleCase(bossType)}:
                          </Text>{" "}
                          <Text
                            className={
                              resistCount > 0
                                ? "font-semibold text-emerald-700 dark:text-emerald-400"
                                : "font-semibold text-amber-800 dark:text-amber-300"
                            }
                          >
                            {resistCount} resist
                          </Text>
                          {" · "}
                          <Text
                            className={
                              weakNames.length > 0
                                ? "font-semibold text-red-600 dark:text-red-400"
                                : "text-ink-muted"
                            }
                          >
                            {weakNames.length} weak
                          </Text>
                          {weakNames.length > 0
                            ? ` (${weakNames.slice(0, 3).join(", ")})`
                            : ""}
                        </Text>
                        {boxResists.length > 0 && (
                          <Text className="text-micro text-ink-subtle">
                            In PC Box that resist {titleCase(bossType)}:{" "}
                            {boxResists.join(", ")}
                          </Text>
                        )}
                      </View>
                    );
                  })()}

                <Pressable
                  onPress={() => setShowAllCaps((v) => !v)}
                  className="flex-row items-center justify-between rounded-tile bg-sunken/70 px-3 py-2 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-ink-muted">
                    {showAllCaps
                      ? "Hide all level caps"
                      : `View all ${GAME_INFO[activeRun.game].name} level caps (${levelCaps.length} Gyms/E4 · ${bossCaps.length} Bosses)`}
                  </Text>
                  <SymbolView
                    name={{
                      ios: showAllCaps ? "chevron.up" : "chevron.down",
                      android: showAllCaps ? "expand_less" : "expand_more",
                      web: showAllCaps ? "expand_less" : "expand_more",
                    }}
                    tintColor={colors["ink-subtle"]}
                    size={16}
                  />
                </Pressable>

                {showAllCaps && (
                  <View className="gap-2 pt-0.5">
                    {bossCaps.length > 0 && (
                      <Segmented
                        options={[
                          {
                            value: "gyms" as CapsView,
                            label: `Gyms & League (${levelCaps.length})`,
                          },
                          {
                            value: "bosses" as CapsView,
                            label: `Rivals & Bosses (${bossCaps.length})`,
                          },
                        ]}
                        value={capsView}
                        onChange={setCapsView}
                        fill
                        small
                      />
                    )}
                    {capsView === "gyms" ? (
                      <View className="gap-1.5">
                        {levelCaps.map((cap, idx) => {
                          const cleared = idx < activeRun.badges;
                          const current = idx === activeRun.badges;
                          return (
                            <Pressable
                              key={cap.label}
                              onPress={() => setBadges(activeRun.id, idx)}
                              className={`flex-row items-center justify-between rounded-tile px-3 py-2 ${
                                current ? "bg-accent/15" : "bg-sunken/50"
                              }`}
                              style={{ opacity: cleared ? 0.5 : 1 }}
                            >
                              <View className="flex-1 flex-row items-center gap-2 pr-2">
                                {cap.type && (
                                  <TypeDot type={cap.type} size={18} />
                                )}
                                <Text
                                  className="shrink text-caption font-semibold text-ink"
                                  numberOfLines={1}
                                >
                                  {cap.label} · {cap.leaderName}
                                </Text>
                              </View>
                              <View className="flex-row items-center gap-2">
                                <Text
                                  className={`text-caption font-bold ${
                                    current ? "text-accent" : "text-ink-muted"
                                  }`}
                                  style={TABULAR}
                                >
                                  Lv. {cap.levelCap}
                                </Text>
                                <Pressable
                                  onPress={(e) => {
                                    e.stopPropagation();
                                    openInLeague(cap.bossKey);
                                  }}
                                  hitSlop={6}
                                  aria-label={`View ${cap.leaderName} in League`}
                                  className="flex-row items-center gap-0.5 rounded-full bg-surface px-2 py-0.5 active:opacity-70"
                                >
                                  <Text className="text-[11px] font-semibold text-accent">
                                    League
                                  </Text>
                                  <SymbolView
                                    name={{
                                      ios: "chevron.right",
                                      android: "chevron_right",
                                      web: "chevron_right",
                                    }}
                                    tintColor={colors.accent}
                                    size={10}
                                  />
                                </Pressable>
                              </View>
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : (
                      <View className="gap-1.5">
                        {bossCaps.map((boss) => (
                          <Pressable
                            key={`${boss.bossKey}-${boss.place}`}
                            onPress={() => openInLeague(boss.bossKey)}
                            className="flex-row items-center justify-between rounded-tile bg-sunken/50 px-3 py-2 active:opacity-70"
                          >
                            <View className="flex-1 gap-0.5 pr-2">
                              <Text
                                className="text-caption font-semibold text-ink"
                                numberOfLines={1}
                              >
                                {boss.name}
                              </Text>
                              <Text
                                className="text-micro text-ink-subtle"
                                numberOfLines={1}
                              >
                                {boss.kind === "rival" ? "Rival" : "Boss"} ·{" "}
                                {boss.place}
                              </Text>
                            </View>
                            <View className="flex-row items-center gap-2">
                              <Text
                                className="text-caption font-bold text-ink-muted"
                                style={TABULAR}
                              >
                                Lv. {boss.levelCap}
                              </Text>
                              <View className="flex-row items-center gap-0.5 rounded-full bg-surface px-2 py-0.5">
                                <Text className="text-[11px] font-semibold text-accent">
                                  League
                                </Text>
                                <SymbolView
                                  name={{
                                    ios: "chevron.right",
                                    android: "chevron_right",
                                    web: "chevron_right",
                                  }}
                                  tintColor={colors.accent}
                                  size={10}
                                />
                              </View>
                            </View>
                          </Pressable>
                        ))}
                      </View>
                    )}
                  </View>
                )}

                <Divider />
              </View>

            {/* Quick run counters (tap to jump to section) */}
            <View className="flex-row gap-2">
              <StatPill
                label="Party"
                value={`${party.length}/${MAX_PARTY_SIZE}`}
                active={tab === "squad"}
                onPress={() => setTab("squad")}
              />
              <StatPill
                label="Box"
                value={String(box.length)}
                onPress={() => setTab("squad")}
              />
              <StatPill
                label="Fallen"
                value={String(dead.length)}
                active={tab === "graveyard"}
                danger={dead.length > 0}
                onPress={() => setTab("graveyard")}
              />
              <StatPill
                label="Routes"
                value={`${activeRun.encounters.length}/${locations.length}`}
                active={tab === "routes"}
                onPress={() => setTab("routes")}
              />
            </View>

            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <View className="flex-row flex-wrap gap-1.5">
                {activeRun.rules.hardcore && <Tag>Hardcore</Tag>}
                {activeRun.rules.dupesClause && <Tag>Dupes Clause</Tag>}
                {activeRun.rules.shinyClause && <Tag>Shiny Clause</Tag>}
              </View>
              {(runWon || (!activeRun.rules.hardcore && party.length > 0)) && (
                <Pressable
                  onPress={openHallOfFame}
                  className="flex-row items-center gap-1.5 rounded-full px-3 py-1.5 active:opacity-80"
                  style={{
                    backgroundColor: runWon ? "#E2B33C" : colors.sunken,
                  }}
                >
                  <SymbolView
                    name={{
                      ios: "crown.fill",
                      android: "workspace_premium",
                      web: "workspace_premium",
                    }}
                    tintColor={
                      runWon
                        ? "#181C26"
                        : scheme === "dark"
                          ? "#FCD34D"
                          : "#B45309"
                    }
                    size={13}
                  />
                  <Text
                    className={`text-caption font-bold ${runWon ? "text-[#181C26]" : "text-ink"}`}
                  >
                    {activeRun.hallOfFame
                      ? "View Hall of Fame"
                      : "Enter Hall of Fame"}
                  </Text>
                </Pressable>
              )}
            </View>
          </Card>

          {/* Section switcher */}
          <Segmented
            options={[
              {
                value: "squad" as NuzlockeTab,
                label: `Squad (${party.length + box.length})`,
              },
              {
                value: "routes" as NuzlockeTab,
                label: `Routes (${activeRun.encounters.length})`,
              },
              {
                value: "graveyard" as NuzlockeTab,
                label: `Graveyard (${dead.length})`,
              },
            ]}
            value={tab}
            onChange={setTab}
            fill
            small
          />

          {/* TAB 1: PARTY & BOX */}
          {tab === "squad" && (
            <View className="gap-5">
              <View className="gap-2">
                <SectionTitle
                  action={
                    <View className="flex-row items-center gap-2">
                      {party.length > 0 && (
                        <Pressable
                          onPress={exportPartyToTeams}
                          hitSlop={6}
                          aria-label="Copy active party to Teams"
                          className="flex-row items-center gap-1 rounded-full bg-sunken px-2.5 py-1 active:opacity-70"
                        >
                          <SymbolView
                            name={{
                              ios: "square.on.square",
                              android: "content_copy",
                              web: "content_copy",
                            }}
                            tintColor={colors.accent}
                            size={12}
                          />
                          <Text className="text-[11px] font-semibold text-accent">
                            Copy to Teams
                          </Text>
                        </Pressable>
                      )}
                      <Text
                        className="text-caption font-semibold text-ink-subtle"
                        style={TABULAR}
                      >
                        {party.length} / {MAX_PARTY_SIZE}
                      </Text>
                    </View>
                  }
                >
                  Active Party
                </SectionTitle>
                {party.length === 0 ? (
                  <Card className="items-center gap-2 p-5">
                    <Text className="text-body font-semibold text-ink">
                      No Pokémon in your party yet
                    </Text>
                    <Text className="text-center text-caption text-ink-muted">
                      Switch to Routes to pick your Starter and first catches.
                    </Text>
                    <Pressable
                      onPress={() => setTab("routes")}
                      className="mt-1 rounded-full bg-accent px-4 py-2 active:opacity-80"
                    >
                      <Text className="text-caption font-bold text-on-accent">
                        Pick Starter &amp; Routes
                      </Text>
                    </Pressable>
                  </Card>
                ) : (
                  <View className="gap-2.5">
                    {(() => {
                      const entries = party.flatMap((enc) => {
                        const sp = enc.pokemonId
                          ? pokemonById.get(enc.pokemonId)
                          : undefined;
                        return sp ? [{ enc, sp }] : [];
                      });
                      const rows: (typeof entries)[] = [];
                      for (let i = 0; i < entries.length; i += 2) {
                        rows.push(entries.slice(i, i + 2));
                      }
                      return rows.map((row, rowIdx) => (
                        <View key={rowIdx} className="flex-row gap-2.5">
                          {row.map(({ enc, sp }) => {
                            const canEvolve =
                              (evolutionsOf.get(sp.id)?.length ?? 0) > 0;
                            const displayName = enc.nickname || sp.name;
                            const tint = hexToRgb(typeColor(sp.type1));
                            const cardGradient = [
                              mix(tint, surface, 0.16),
                              mix(tint, surface, 0.03),
                            ] as const;
                            return (
                              <Pressable
                                key={enc.locationId}
                                onPress={() => setSelectedMon(enc)}
                                className="overflow-hidden rounded-card bg-surface p-3 active:opacity-80"
                                style={{ flex: 1, flexBasis: 0 }}
                              >
                                <LinearGradient
                                  colors={cardGradient}
                                  start={{ x: 0, y: 0 }}
                                  end={{ x: 1, y: 1 }}
                                  style={{ position: "absolute", inset: 0 }}
                                />
                                <View className="flex-row items-center justify-between">
                                  <View className="flex-row gap-1">
                                    <TypeDot type={sp.type1} size={16} />
                                    {sp.type2 && (
                                      <TypeDot type={sp.type2} size={16} />
                                    )}
                                  </View>
                                  <View className="flex-row items-center gap-1">
                                    {enc.shiny && (
                                      <SymbolView
                                        name={{
                                          ios: "sparkles",
                                          android: "auto_awesome",
                                          web: "auto_awesome",
                                        }}
                                        tintColor="#E2B33C"
                                        size={14}
                                      />
                                    )}
                                    {canEvolve && (
                                      <SymbolView
                                        name={{
                                          ios: "arrow.up.circle.fill",
                                          android: "upgrade",
                                          web: "upgrade",
                                        }}
                                        tintColor={colors.accent}
                                        size={15}
                                      />
                                    )}
                                  </View>
                                </View>
                                <View className="items-center py-1">
                                  <Sprite
                                    id={sp.id}
                                    size={72}
                                    game={activeRun.game}
                                    shiny={enc.shiny}
                                  />
                                </View>
                                <Text
                                  className="text-center text-callout font-bold text-ink"
                                  numberOfLines={1}
                                >
                                  {displayName}
                                </Text>
                                <Text
                                  className="text-center text-caption text-ink-subtle"
                                  numberOfLines={1}
                                >
                                  {enc.nickname ? sp.name : enc.locationName}
                                </Text>

                                {/* 1-tap Box / RIP quick actions */}
                                <View className="mt-2.5 flex-row gap-1.5">
                                  <Pressable
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      quickMove(enc, "box", displayName);
                                    }}
                                    hitSlop={4}
                                    aria-label={`Move ${displayName} to PC Box`}
                                    style={{ flex: 1, flexBasis: 0 }}
                                    className="flex-row items-center justify-center gap-1 rounded-lg bg-sunken/80 py-1.5 active:opacity-60"
                                  >
                                    <SymbolView
                                      name={{
                                        ios: "archivebox",
                                        android: "inventory_2",
                                        web: "inventory_2",
                                      }}
                                      tintColor={colors["ink-muted"]}
                                      size={12}
                                    />
                                    <Text className="text-[11px] font-semibold text-ink-muted">
                                      Box
                                    </Text>
                                  </Pressable>
                                  <Pressable
                                    onPress={(e) => {
                                      e.stopPropagation();
                                      quickMove(enc, "dead", displayName);
                                    }}
                                    hitSlop={4}
                                    aria-label={`Mark ${displayName} fallen`}
                                    style={{ flex: 1, flexBasis: 0 }}
                                    className="flex-row items-center justify-center gap-1 rounded-lg bg-red-500/10 py-1.5 active:opacity-60"
                                  >
                                    <SymbolView
                                      name={{
                                        ios: "heart.slash",
                                        android: "heart_broken",
                                        web: "heart_broken",
                                      }}
                                      tintColor="#EF4444"
                                      size={12}
                                    />
                                    <Text className="text-[11px] font-semibold text-red-600 dark:text-red-400">
                                      RIP
                                    </Text>
                                  </Pressable>
                                </View>
                              </Pressable>
                            );
                          })}
                          {row.length === 1 && (
                            <View style={{ flex: 1, flexBasis: 0 }} />
                          )}
                        </View>
                      ));
                    })()}
                  </View>
                )}
              </View>

              <View className="gap-2">
                <SectionTitle>{`PC Box (${box.length})`}</SectionTitle>
                {box.length === 0 ? (
                  <Card className="p-4">
                    <Text className="text-center text-callout text-ink-muted">
                      Your PC Box is empty. Catches beyond 6 appear here.
                    </Text>
                  </Card>
                ) : (
                  <Card>
                    {box.map((enc, i) => {
                      const sp = enc.pokemonId
                        ? pokemonById.get(enc.pokemonId)
                        : undefined;
                      if (!sp) return null;
                      const partyFull = party.length >= MAX_PARTY_SIZE;
                      const isSwapping = swappingBoxLocId === enc.locationId;
                      return (
                        <View key={enc.locationId}>
                          {i > 0 && <Divider className="ml-16" />}
                          <Pressable
                            onPress={() => setSelectedMon(enc)}
                            className="flex-row items-center gap-2.5 px-3 py-2 active:bg-sunken"
                          >
                            <Sprite
                              id={sp.id}
                              size={46}
                              game={activeRun.game}
                              shiny={enc.shiny}
                            />
                            <View className="flex-1">
                              <Text
                                className="text-body font-semibold text-ink"
                                numberOfLines={1}
                              >
                                {enc.nickname || sp.name}
                              </Text>
                              <Text
                                className="text-caption text-ink-subtle"
                                numberOfLines={1}
                              >
                                {enc.nickname ? `${sp.name} · ` : ""}
                                {enc.locationName}
                              </Text>
                            </View>
                            {/* 1-tap Party/Swap + RIP buttons */}
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                if (partyFull) {
                                  setSwappingBoxLocId(
                                    isSwapping ? null : enc.locationId,
                                  );
                                } else {
                                  setSwappingBoxLocId(null);
                                  quickMove(
                                    enc,
                                    "party",
                                    enc.nickname || sp.name,
                                  );
                                }
                              }}
                              hitSlop={4}
                              aria-label={
                                partyFull
                                  ? `Swap ${enc.nickname || sp.name} into party`
                                  : `Move ${enc.nickname || sp.name} to party`
                              }
                              className={`flex-row items-center gap-1 rounded-full px-2.5 py-1.5 active:opacity-70 ${
                                isSwapping
                                  ? "bg-ink"
                                  : partyFull
                                    ? "bg-sunken"
                                    : "bg-accent"
                              }`}
                            >
                              <SymbolView
                                name={{
                                  ios: partyFull
                                    ? "arrow.left.arrow.right"
                                    : "arrow.up",
                                  android: partyFull
                                    ? "swap_horiz"
                                    : "arrow_upward",
                                  web: partyFull
                                    ? "swap_horiz"
                                    : "arrow_upward",
                                }}
                                tintColor={
                                  isSwapping
                                    ? colors.canvas
                                    : partyFull
                                      ? colors.ink
                                      : colors["on-accent"]
                                }
                                size={12}
                              />
                              <Text
                                className={`text-caption font-semibold ${
                                  isSwapping
                                    ? "text-canvas"
                                    : partyFull
                                      ? "text-ink"
                                      : "text-on-accent"
                                }`}
                              >
                                {partyFull ? "Swap" : "Party"}
                              </Text>
                            </Pressable>
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                setSwappingBoxLocId(null);
                                quickMove(enc, "dead", enc.nickname || sp.name);
                              }}
                              hitSlop={6}
                              aria-label={`Mark ${enc.nickname || sp.name} fallen`}
                              className="h-8 w-8 items-center justify-center rounded-full bg-red-500/10 active:opacity-60"
                            >
                              <SymbolView
                                name={{
                                  ios: "heart.slash",
                                  android: "heart_broken",
                                  web: "heart_broken",
                                }}
                                tintColor="#EF4444"
                                size={14}
                              />
                            </Pressable>
                          </Pressable>

                          {/* Inline 1-tap swap strip when party is full */}
                          {isSwapping && (
                            <View className="gap-1.5 bg-sunken/70 px-3 py-2.5">
                              <Text className="text-caption font-semibold text-ink-muted">
                                Tap a party member to swap with{" "}
                                {enc.nickname || sp.name}:
                              </Text>
                              <View className="flex-row justify-between gap-1">
                                {party.map((pm) => {
                                  const psp = pm.pokemonId
                                    ? pokemonById.get(pm.pokemonId)
                                    : undefined;
                                  if (!psp) return null;
                                  return (
                                    <Pressable
                                      key={pm.locationId}
                                      onPress={() => {
                                        swapEncounters(
                                          activeRun.id,
                                          enc.locationId,
                                          pm.locationId,
                                        );
                                        setSwappingBoxLocId(null);
                                      }}
                                      className="flex-1 items-center rounded-tile bg-surface py-1 active:opacity-70"
                                    >
                                      <Sprite
                                        id={psp.id}
                                        size={36}
                                        game={activeRun.game}
                                        shiny={pm.shiny}
                                      />
                                      <Text
                                        numberOfLines={1}
                                        className="px-0.5 text-[10px] font-semibold text-ink"
                                      >
                                        {pm.nickname || psp.name}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </Card>
                )}
              </View>
            </View>
          )}

          {/* TAB 2: ROUTES */}
          {tab === "routes" && (
            <View className="gap-3">
              <Segmented
                options={[
                  { value: "list" as RouteView, label: "Route List" },
                  { value: "map" as RouteView, label: "Region Map" },
                ]}
                value={routeView}
                onChange={setRouteView}
                fill
                small
              />

              {routeView === "map" ? (
                <NuzlockeRouteMap
                  key={activeRun.id}
                  game={activeRun.game}
                  locations={locations}
                  encounterByLoc={encounterByLoc}
                  pokemonById={pokemonById}
                  onEditLocation={setEditingLocation}
                  onSelectMon={setSelectedMon}
                />
              ) : (
                <>
                  <SearchField
                    value={routeQuery}
                    onChange={setRouteQuery}
                    placeholder="Search route, town, or cave"
                    clearable
                  />
                  <Segmented
                    options={[
                      {
                        value: "all" as RouteFilter,
                        label: `All (${locations.length})`,
                      },
                      {
                        value: "open" as RouteFilter,
                        label: `Open (${openRouteCount})`,
                      },
                      ...(showFreshFilter
                        ? [
                            {
                              value: "fresh" as RouteFilter,
                              label: `New (${freshRouteCount})`,
                            },
                          ]
                        : []),
                      {
                        value: "logged" as RouteFilter,
                        label: `Done (${encounterByLoc.size})`,
                      },
                    ]}
                    value={effectiveRouteFilter}
                    onChange={setRouteFilter}
                    fill
                    small
                  />

                  <Card>
                    {filteredLocations.map((loc, i) => {
                      const enc = encounterByLoc.get(loc.id);
                      const sp =
                        enc?.pokemonId !== null && enc?.pokemonId !== undefined
                          ? pokemonById.get(enc.pokemonId)
                          : undefined;
                      const isUnpickedStarter = loc.kind === "starter" && !enc;
                      const dupes =
                        !enc &&
                        loc.kind !== "starter" &&
                        activeRun.rules.dupesClause &&
                        runCaughtFamilies.size > 0
                          ? routeDupeBreakdown(
                              loc.pokemonIds,
                              runCaughtFamilies,
                              familyOf,
                            )
                          : null;
                      return (
                        <View key={loc.id}>
                          {i > 0 && <Divider className="ml-4" />}
                          <Pressable
                            onPress={() => setEditingLocation(loc)}
                            className={`flex-row items-center gap-3 px-4 py-3 active:bg-sunken ${
                              isUnpickedStarter ? "bg-accent/10" : ""
                            }`}
                          >
                            {sp ? (
                              <View
                                style={{
                                  opacity:
                                    enc?.status === "missed" ||
                                    enc?.placement === "dead"
                                      ? 0.45
                                      : 1,
                                }}
                              >
                                <Sprite
                                  id={sp.id}
                                  size={42}
                                  game={activeRun.game}
                                  shiny={enc?.shiny}
                                />
                              </View>
                            ) : (
                              <View
                                className={`h-[42px] w-[42px] items-center justify-center rounded-tile ${
                                  isUnpickedStarter
                                    ? "bg-accent/20"
                                    : "bg-sunken"
                                }`}
                              >
                                <SymbolView
                                  name={{
                                    ios:
                                      loc.kind === "starter"
                                        ? "star.fill"
                                        : "mappin",
                                    android:
                                      loc.kind === "starter" ? "star" : "place",
                                    web:
                                      loc.kind === "starter" ? "star" : "place",
                                  }}
                                  tintColor={
                                    isUnpickedStarter
                                      ? colors.accent
                                      : colors["ink-subtle"]
                                  }
                                  size={18}
                                />
                              </View>
                            )}
                            <View className="flex-1 gap-0.5">
                              <Text
                                className="text-body font-semibold text-ink"
                                numberOfLines={2}
                              >
                                {loc.name}
                              </Text>
                              {enc ? (
                                <Text
                                  className="text-caption text-ink-muted"
                                  numberOfLines={1}
                                >
                                  {enc.status === "missed"
                                    ? sp
                                      ? `Missed (${sp.name})`
                                      : "Encounter missed"
                                    : enc.nickname
                                      ? `${enc.nickname} (${sp?.name ?? ""})`
                                      : (sp?.name ?? "Recorded")}
                                </Text>
                              ) : dupes ? (
                                <Text
                                  className={`text-caption ${
                                    dupes.allDupes
                                      ? "font-medium text-amber-800 dark:text-amber-300"
                                      : "text-ink-subtle"
                                  }`}
                                >
                                  {dupes.allDupes
                                    ? `All ${dupes.total} species already caught`
                                    : `${dupes.freshCount} of ${dupes.total} new species`}
                                </Text>
                              ) : (
                                <Text className="text-caption text-ink-subtle">
                                  {loc.kind === "starter"
                                    ? "Pick your starter"
                                    : `${loc.pokemonIds.length} species available`}
                                </Text>
                              )}
                            </View>
                            {enc ? (
                              <RouteStatusPill encounter={enc} />
                            ) : (
                              <View
                                className={`rounded-full px-3 py-1 ${
                                  isUnpickedStarter
                                    ? "bg-accent"
                                    : dupes?.allDupes
                                      ? "bg-amber-500/15"
                                      : "bg-sunken"
                                }`}
                              >
                                <Text
                                  className={`text-caption font-semibold ${
                                    isUnpickedStarter
                                      ? "text-on-accent"
                                      : dupes?.allDupes
                                        ? "text-amber-800 dark:text-amber-300"
                                        : "text-ink-muted"
                                  }`}
                                >
                                  {isUnpickedStarter
                                    ? "Pick"
                                    : dupes?.allDupes
                                      ? "Dupes"
                                      : "Add"}
                                </Text>
                              </View>
                            )}
                          </Pressable>
                        </View>
                      );
                    })}
                    {filteredLocations.length === 0 && (
                      <Text className="p-6 text-center text-callout text-ink-muted">
                        No matching routes.
                      </Text>
                    )}
                  </Card>
                </>
              )}
            </View>
          )}

          {/* TAB 3: GRAVEYARD */}
          {tab === "graveyard" && (
            <View className="gap-2">
              <SectionTitle>Fallen Pokémon</SectionTitle>
              {dead.length === 0 ? (
                <Card className="items-center gap-1.5 p-6">
                  <Text className="text-body font-semibold text-ink">
                    No casualties so far
                  </Text>
                  <Text className="text-center text-caption text-ink-muted">
                    Stay sharp—don&apos;t forget to check the next Gym
                    Leader&apos;s team in the League tab.
                  </Text>
                </Card>
              ) : (
                <Card>
                  {dead.map((enc, i) => {
                    const sp = enc.pokemonId
                      ? pokemonById.get(enc.pokemonId)
                      : undefined;
                    if (!sp) return null;
                    return (
                      <View key={enc.locationId}>
                        {i > 0 && <Divider className="ml-16" />}
                        <Pressable
                          onPress={() => setSelectedMon(enc)}
                          className="flex-row items-center gap-3 px-3 py-2.5 active:bg-sunken"
                        >
                          <View style={{ opacity: 0.45 }}>
                            <Sprite
                              id={sp.id}
                              size={48}
                              game={activeRun.game}
                              shiny={enc.shiny}
                            />
                          </View>
                          <View className="flex-1 gap-0.5">
                            <Text
                              className="text-body font-semibold text-ink"
                              numberOfLines={1}
                            >
                              {enc.nickname || sp.name}
                            </Text>
                            <Text className="text-caption text-ink-muted">
                              {enc.nickname ? `${sp.name} · ` : ""}
                              Met at {enc.locationName}
                            </Text>
                            {enc.causeOfDeath && (
                              <Text className="text-caption text-ink-subtle">
                                Fallen: {enc.causeOfDeath}
                              </Text>
                            )}
                          </View>
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation();
                              quickMove(enc, "box", enc.nickname || sp.name);
                            }}
                            hitSlop={6}
                            aria-label={`Revive ${enc.nickname || sp.name} to PC Box`}
                            className="flex-row items-center gap-1 rounded-full bg-sunken px-2.5 py-1.5 active:opacity-60"
                          >
                            <SymbolView
                              name={{
                                ios: "arrow.uturn.backward",
                                android: "undo",
                                web: "undo",
                              }}
                              tintColor={colors["ink-muted"]}
                              size={12}
                            />
                            <Text className="text-caption font-semibold text-ink-muted">
                              Revive
                            </Text>
                          </Pressable>
                        </Pressable>
                      </View>
                    );
                  })}
                </Card>
              )}
            </View>
          )}
        </View>
      </ScrollView>

      <RunModal
        visible={runModalOpen}
        initialTab={runModalTab}
        defaultGame={activeRun.game}
        runs={runs}
        activeRunId={activeRun.id}
        onClose={() => setRunModalOpen(false)}
        onSelectRun={selectRun}
        onCreateRun={startRun}
        onDeleteRun={deleteRun}
      />

      <EncounterModal
        visible={editingLocation !== null}
        location={editingLocation}
        existing={
          editingLocation
            ? (encounterByLoc.get(editingLocation.id) ?? null)
            : null
        }
        game={activeRun.game}
        rules={activeRun.rules}
        partyCount={party.length}
        allPokemon={allPokemon}
        caughtFamilies={caughtFamilies}
        familyOf={familyOf}
        onClose={() => setEditingLocation(null)}
        onSave={(enc) => saveEncounter(activeRun.id, enc)}
        onClear={(locId) => clearEncounter(activeRun.id, locId)}
      />

      <MonActionModal
        visible={selectedMon !== null}
        encounter={selectedMon}
        species={selectedSpecies}
        game={activeRun.game}
        partyCount={party.length}
        nextEvolutions={
          selectedSpecies ? (evolutionsOf.get(selectedSpecies.id) ?? []) : []
        }
        onClose={() => setSelectedMon(null)}
        onMove={(placement, cause) => {
          if (selectedMon) {
            moveEncounter(
              activeRun.id,
              selectedMon.locationId,
              placement,
              cause,
            );
          }
        }}
        onEvolve={(nextId) => {
          if (selectedMon) {
            evolveMon(activeRun.id, selectedMon.locationId, nextId);
          }
        }}
        onEditRoute={() => {
          if (!selectedMon) return;
          const loc = locations.find((l) => l.id === selectedMon.locationId);
          if (loc) setEditingLocation(loc);
        }}
      />

      <HallOfFameModal
        visible={hofOpen}
        run={activeRun}
        pokemonById={pokemonById}
        onClose={() => setHofOpen(false)}
        onUpdateSnapshot={() => inductRun(activeRun.id)}
      />

      {/* 1-tap Undo banner after quick Party/Box/RIP moves */}
      {undoToast && undoToast.runId === activeRun.id && (
        <View className="absolute bottom-3 left-4 right-4 flex-row items-center justify-between gap-3 rounded-card bg-ink px-4 py-3 shadow-md">
          <Text
            className="flex-1 text-callout font-semibold text-canvas"
            numberOfLines={1}
          >
            {undoToast.message}
          </Text>
          <Pressable
            onPress={() => {
              moveEncounter(
                undoToast.runId,
                undoToast.locationId,
                undoToast.previousPlacement,
                undoToast.previousCauseOfDeath,
              );
              setUndoToast(null);
            }}
            hitSlop={8}
            className="rounded-full bg-accent px-3 py-1 active:opacity-80"
          >
            <Text className="text-caption font-bold text-on-accent">Undo</Text>
          </Pressable>
          <Pressable
            onPress={() => setUndoToast(null)}
            hitSlop={8}
            aria-label="Dismiss"
          >
            <SymbolView
              name={{ ios: "xmark", android: "close", web: "close" }}
              tintColor={colors.canvas}
              size={14}
            />
          </Pressable>
        </View>
      )}
    </View>
  );
}

function RouteStatusPill({ encounter }: { encounter: NuzlockeEncounter }) {
  if (encounter.status === "missed") {
    return (
      <View className="rounded-full bg-sunken/70 px-2.5 py-0.5">
        <Text className="text-caption font-semibold text-ink-subtle">
          Missed
        </Text>
      </View>
    );
  }
  if (encounter.placement === "party") {
    return (
      <View className="rounded-full bg-accent/15 px-2.5 py-0.5">
        <Text className="text-caption font-semibold text-accent">Party</Text>
      </View>
    );
  }
  if (encounter.placement === "dead") {
    return (
      <View className="rounded-full bg-red-500/15 px-2.5 py-0.5">
        <Text className="text-caption font-semibold text-red-600 dark:text-red-400">
          RIP
        </Text>
      </View>
    );
  }
  return (
    <View className="rounded-full bg-sunken px-2.5 py-0.5">
      <Text className="text-caption font-semibold text-ink-muted">Box</Text>
    </View>
  );
}

function StatPill({
  label,
  value,
  active = false,
  danger = false,
  onPress,
}: {
  label: string;
  value: string;
  active?: boolean;
  danger?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{ flex: 1, flexBasis: 0 }}
      className={`items-center rounded-tile py-2 active:opacity-70 ${
        active ? "bg-accent/15" : "bg-sunken"
      }`}
    >
      <Text
        className={`text-callout font-bold ${
          danger
            ? "text-red-600 dark:text-red-400"
            : active
              ? "text-accent"
              : "text-ink"
        }`}
        style={TABULAR}
      >
        {value}
      </Text>
      <Text className="text-caption text-ink-subtle">{label}</Text>
    </Pressable>
  );
}
