import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { EncounterModal } from "@/components/nuzlocke/encounter-modal";
import { HallOfFameModal } from "@/components/nuzlocke/hall-of-fame-modal";
import { MonActionModal } from "@/components/nuzlocke/mon-action-modal";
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
import {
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
  type NuzlockeEncounter,
} from "@/lib/nuzlocke";
import { newMember } from "@/lib/teams";
import { useCurrentGame } from "@/state/current-game";
import { useNuzlocke } from "@/state/nuzlocke";
import { useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

type NuzlockeTab = "squad" | "routes" | "graveyard";
type RouteFilter = "all" | "open" | "logged";

/** 5th tab: Gen 3 Nuzlocke companion (can be hidden in Settings). */
export default function NuzlockeScreen() {
  const db = useDb();
  const colors = useColors();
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
  const [routeFilter, setRouteFilter] = useState<RouteFilter>("all");
  const [routeQuery, setRouteQuery] = useState("");
  const [showAllCaps, setShowAllCaps] = useState(false);
  /** Location ID of a boxed mon currently choosing a party slot to swap with. */
  const [swappingBoxLocId, setSwappingBoxLocId] = useState<number | null>(null);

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
  const locations = useMemo(
    () => getNuzlockeLocations(db, runGame),
    [db, runGame],
  );
  const levelCaps = useMemo(() => getLevelCaps(db, runGame), [db, runGame]);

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

  const caughtFamilies = useMemo(
    () =>
      activeRun
        ? caughtFamilyIds(activeRun, familyOf, editingLocation?.id)
        : new Set<number>(),
    [activeRun, familyOf, editingLocation?.id],
  );

  const filteredLocations = useMemo(() => {
    const q = routeQuery.trim().toLowerCase();
    return locations.filter((loc) => {
      const hasEnc = encounterByLoc.has(loc.id);
      if (routeFilter === "open" && hasEnc) return false;
      if (routeFilter === "logged" && !hasEnc) return false;
      if (!q) return true;
      return loc.name.toLowerCase().includes(q);
    });
  }, [locations, encounterByLoc, routeFilter, routeQuery]);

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
          {/* Level cap & summary card */}
          <Card className="gap-3.5 p-4">
            {activeRun.rules.hardcore && (
              <View className="gap-2.5">
                <View className="flex-row items-center justify-between gap-2">
                  <Pressable
                    onPress={
                      nextCap
                        ? () => openInLeague(nextCap.bossKey)
                        : openHallOfFame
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
                        ? `Next Level Cap · ${nextCap.label}`
                        : "Run Complete"}
                    </Text>
                    {nextCap ? (
                      <View className="flex-row items-center gap-2">
                        <Text
                          className="text-title font-bold text-ink"
                          style={TABULAR}
                        >
                          Lv. {nextCap.levelCap}
                        </Text>
                        {nextCap.type && (
                          <TypeDot type={nextCap.type} size={20} />
                        )}
                        <Text
                          className="shrink text-callout font-semibold text-accent"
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
                    ) : (
                      <View className="flex-row items-center gap-1.5">
                        <SymbolView
                          name={{
                            ios: "crown.fill",
                            android: "workspace_premium",
                            web: "workspace_premium",
                          }}
                          tintColor="#E2B33C"
                          size={18}
                        />
                        <Text
                          className="text-title font-bold"
                          style={{ color: "#E2B33C" }}
                        >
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

                <Pressable
                  onPress={() => setShowAllCaps((v) => !v)}
                  className="flex-row items-center justify-between rounded-tile bg-sunken/70 px-3 py-2 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-ink-muted">
                    {showAllCaps
                      ? "Hide all level caps"
                      : `View all ${levelCaps.length} ${GAME_INFO[activeRun.game].name} level caps`}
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
                  <View className="gap-1.5 pt-0.5">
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
                          <View className="flex-1 flex-row items-center gap-2">
                            {cap.type && <TypeDot type={cap.type} size={18} />}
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
                )}

                <Divider />
              </View>
            )}

            {/* Quick run counters */}
            <View className="flex-row gap-2">
              <StatPill
                label="Party"
                value={`${party.length}/${MAX_PARTY_SIZE}`}
              />
              <StatPill label="Box" value={String(box.length)} />
              <StatPill label="Fallen" value={String(dead.length)} />
              <StatPill
                label="Routes"
                value={`${activeRun.encounters.length}/${locations.length}`}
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
                    tintColor={runWon ? "#FFFFFF" : "#E2B33C"}
                    size={13}
                  />
                  <Text
                    className={`text-caption font-bold ${runWon ? "text-white" : "text-ink"}`}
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
                      Switch to Routes to log your Starter and first catches.
                    </Text>
                    <Pressable
                      onPress={() => setTab("routes")}
                      className="mt-1 rounded-full bg-accent px-4 py-2 active:opacity-80"
                    >
                      <Text className="text-caption font-bold text-on-accent">
                        Log Starter &amp; Routes
                      </Text>
                    </Pressable>
                  </Card>
                ) : (
                  <View className="flex-row flex-wrap gap-2.5">
                    {party.map((enc) => {
                      const sp = enc.pokemonId
                        ? pokemonById.get(enc.pokemonId)
                        : undefined;
                      if (!sp) return null;
                      const canEvolve =
                        (evolutionsOf.get(sp.id)?.length ?? 0) > 0;
                      return (
                        <Pressable
                          key={enc.locationId}
                          onPress={() => setSelectedMon(enc)}
                          className="rounded-card bg-surface p-3 active:opacity-80"
                          style={{ width: "48.5%" }}
                        >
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
                            {enc.nickname || sp.name}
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
                                moveEncounter(
                                  activeRun.id,
                                  enc.locationId,
                                  "box",
                                );
                              }}
                              hitSlop={4}
                              aria-label={`Move ${enc.nickname || sp.name} to PC Box`}
                              className="flex-1 flex-row items-center justify-center gap-1 rounded-lg bg-sunken py-1.5 active:opacity-60"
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
                                moveEncounter(
                                  activeRun.id,
                                  enc.locationId,
                                  "dead",
                                );
                              }}
                              hitSlop={4}
                              aria-label={`Mark ${enc.nickname || sp.name} fallen`}
                              className="flex-1 flex-row items-center justify-center gap-1 rounded-lg bg-sunken py-1.5 active:opacity-60"
                            >
                              <SymbolView
                                name={{
                                  ios: "heart.slash",
                                  android: "heart_broken",
                                  web: "heart_broken",
                                }}
                                tintColor={colors["ink-muted"]}
                                size={12}
                              />
                              <Text className="text-[11px] font-semibold text-ink-muted">
                                RIP
                              </Text>
                            </Pressable>
                          </View>
                        </Pressable>
                      );
                    })}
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
                                  moveEncounter(
                                    activeRun.id,
                                    enc.locationId,
                                    "party",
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
                                moveEncounter(
                                  activeRun.id,
                                  enc.locationId,
                                  "dead",
                                );
                              }}
                              hitSlop={6}
                              aria-label={`Mark ${enc.nickname || sp.name} fallen`}
                              className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-60"
                            >
                              <SymbolView
                                name={{
                                  ios: "heart.slash",
                                  android: "heart_broken",
                                  web: "heart_broken",
                                }}
                                tintColor={colors["ink-muted"]}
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
              <SearchField
                value={routeQuery}
                onChange={setRouteQuery}
                placeholder="Search route, town, or cave"
                clearable
              />
              <Segmented
                options={[
                  { value: "all" as RouteFilter, label: "All" },
                  { value: "open" as RouteFilter, label: "Open" },
                  { value: "logged" as RouteFilter, label: "Logged" },
                ]}
                value={routeFilter}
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
                  return (
                    <View key={loc.id}>
                      {i > 0 && <Divider className="ml-4" />}
                      <Pressable
                        onPress={() => setEditingLocation(loc)}
                        className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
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
                          <View className="h-[42px] w-[42px] items-center justify-center rounded-tile bg-sunken">
                            <SymbolView
                              name={{
                                ios:
                                  loc.kind === "starter"
                                    ? "star.fill"
                                    : "mappin",
                                android:
                                  loc.kind === "starter" ? "star" : "place",
                                web: loc.kind === "starter" ? "star" : "place",
                              }}
                              tintColor={colors["ink-subtle"]}
                              size={18}
                            />
                          </View>
                        )}
                        <View className="flex-1 gap-0.5">
                          <Text
                            className="text-body font-semibold text-ink"
                            numberOfLines={1}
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
                                  : (sp?.name ?? "Logged")}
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
                          <Tag>
                            {enc.status === "missed"
                              ? "Missed"
                              : enc.placement === "party"
                                ? "Party"
                                : enc.placement === "dead"
                                  ? "RIP"
                                  : "Box"}
                          </Tag>
                        ) : (
                          <View className="rounded-full bg-sunken px-3 py-1">
                            <Text className="text-caption font-semibold text-ink-muted">
                              Log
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
                              moveEncounter(
                                activeRun.id,
                                enc.locationId,
                                "box",
                              );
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
                              Box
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
    </View>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <View className="flex-1 items-center rounded-tile bg-sunken py-2">
      <Text className="text-callout font-bold text-ink" style={TABULAR}>
        {value}
      </Text>
      <Text className="text-caption text-ink-subtle">{label}</Text>
    </View>
  );
}
