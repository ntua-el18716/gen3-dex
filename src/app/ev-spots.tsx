import { Link, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  memo,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  EvCounterCard,
  ITEM_EXP_SHARE,
  type EvSlot,
  type LinkedEvMember,
} from "@/components/ev-counter";
import { GamePicker } from "@/components/game-picker";
import { ItemIcon } from "@/components/item-icon";
import { Sprite } from "@/components/sprite";
import {
  TeamMemberPickerModal,
  type TeamMemberChoice,
} from "@/components/teams/member-picker-modal";
import { Card, Chevron, Pills, Segmented, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import { getEvTrainingSpots, hasCachedEvSlots } from "@/db/ev-queries";
import { STATS, type Stat } from "@/db/schema";
import { listSpecies } from "@/db/team-queries";
import {
  applyEvBerry,
  applyEvGain,
  applyVitamin,
  defaultExpShareCounter,
  EV_BERRY_NAME,
  EV_VITAMIN_NAME,
  formatEvGainSummary,
  parseEvCounterState,
  remainingToTarget,
  serializeEvCounterState,
  setEvTarget,
} from "@/lib/ev-counter";
import {
  encountersForEvs,
  type EvBonus,
  type EvMethodFilter,
  type EvSpot,
  type EvSpotMon,
} from "@/lib/ev-spots";
import { GAME_INFO } from "@/lib/games";
import { METHOD_LABELS } from "@/lib/places";
import { readPreference, writePreference } from "@/lib/preferences";
import { DISPLAY_STATS, STAT_NAME, STAT_SHORT } from "@/lib/stat-labels";
import { uniformSpread, type StatSpread } from "@/lib/stats";
import { evTotal, MAX_EV, MAX_EV_TOTAL } from "@/lib/teams";
import { useCurrentGame } from "@/state/current-game";
import { useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

const EV_COUNTER_KEY = "ev-counter";
const MAX_HISTORY = 30;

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
 * encounter for the chosen stat, paired with a live EV training counter that
 * syncs with saved team members and logs wild KOs on tap.
 */
export default function EvSpotsScreen() {
  const params = useLocalSearchParams<{
    stat?: string;
    team?: string;
    slot?: string;
  }>();
  const db = useDb();
  const colors = useColors();
  const { game } = useCurrentGame();
  const { teams, updateTeam } = useTeams();

  const initialPersisted = useMemo(
    () => parseEvCounterState(readPreference(EV_COUNTER_KEY)),
    [],
  );

  // If opened from a Team Builder member (?team=...&slot=...), link and load their EVs.
  const initialLinked = useMemo(() => {
    if (!params.team || params.slot === undefined) return null;
    const slotNum = Number(params.slot);
    if (!Number.isInteger(slotNum) || slotNum < 0) return null;
    const foundTeam = teams.find((t) => t.id === params.team);
    const foundMember = foundTeam?.members[slotNum];
    if (!foundTeam || !foundMember) return null;
    return { teamId: foundTeam.id, slot: slotNum, evs: foundMember.evs };
    // Only evaluate initial route link once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [stat, setStat] = useState<Stat>(() => parseStat(params.stat));
  const [method, setMethod] = useState<EvMethodFilter>("all");
  const [pureOnly, setPureOnly] = useState(false);
  const [bonus, setBonus] = useState<EvBonus>(initialPersisted.bonus);

  const initialShare = initialPersisted.expShare ?? defaultExpShareCounter();

  const [evs, setEvs] = useState<StatSpread>(() =>
    initialLinked ? { ...initialLinked.evs } : initialPersisted.evs,
  );
  const [targets, setTargets] = useState<StatSpread>(initialPersisted.targets);
  const [expShareEnabled, setExpShareEnabled] = useState<boolean>(
    initialShare.enabled,
  );
  const [expShareEvs, setExpShareEvs] = useState<StatSpread>(initialShare.evs);
  const [expShareTargets, setExpShareTargets] = useState<StatSpread>(
    initialShare.targets,
  );
  const [expSharePokerus, setExpSharePokerus] = useState<boolean>(
    initialShare.pokerus,
  );
  const [activeSlot, setActiveSlot] = useState<EvSlot>("lead");
  const [history, setHistory] = useState<
    { lead: StatSpread; share: StatSpread }[]
  >([]);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [counterExpanded, setCounterExpanded] = useState<boolean>(
    () =>
      Boolean(initialLinked) ||
      evTotal(initialPersisted.evs) > 0 ||
      initialShare.enabled,
  );
  const [linkedRef, setLinkedRef] = useState<{
    teamId: string;
    slot: number;
  } | null>(() =>
    initialLinked
      ? { teamId: initialLinked.teamId, slot: initialLinked.slot }
      : null,
  );
  const [shareLinkedRef, setShareLinkedRef] = useState<{
    teamId: string;
    slot: number;
  } | null>(null);
  const [pickerTarget, setPickerTarget] = useState<EvSlot>("lead");
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [savedNoticeSlot, setSavedNoticeSlot] = useState<EvSlot | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const didMount = useRef(false);
  const [ready, setReady] = useState(() => hasCachedEvSlots(db, game));

  useEffect(() => {
    if (ready) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    writePreference(
      EV_COUNTER_KEY,
      serializeEvCounterState({
        evs,
        targets,
        bonus,
        expShare: {
          enabled: expShareEnabled,
          evs: expShareEvs,
          targets: expShareTargets,
          pokerus: expSharePokerus,
        },
      }),
    );
  }, [
    evs,
    targets,
    bonus,
    expShareEnabled,
    expShareEvs,
    expShareTargets,
    expSharePokerus,
  ]);

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    },
    [],
  );

  const speciesNames = useMemo(
    () => new Map(listSpecies(db).map((s) => [s.id, s.name])),
    [db],
  );

  const teamChoices: TeamMemberChoice[] = useMemo(() => {
    const out: TeamMemberChoice[] = [];
    for (const t of teams) {
      t.members.forEach((member, slot) => {
        out.push({
          teamId: t.id,
          teamName: t.name,
          game: t.game,
          slot,
          member,
          pokemonName:
            speciesNames.get(member.pokemonId) ?? `#${member.pokemonId}`,
        });
      });
    }
    return out;
  }, [teams, speciesNames]);

  const resolveLinkedMember = (
    ref: { teamId: string; slot: number } | null,
  ): LinkedEvMember | null => {
    if (!ref) return null;
    const t = teams.find((x) => x.id === ref.teamId);
    const m = t?.members[ref.slot];
    if (!t || !m) return null;
    return {
      teamId: t.id,
      teamName: t.name,
      slot: ref.slot,
      pokemonId: m.pokemonId,
      pokemonName: speciesNames.get(m.pokemonId) ?? `#${m.pokemonId}`,
      savedEvs: m.evs,
    };
  };

  const leadLinkedMember = useMemo(
    () => resolveLinkedMember(linkedRef),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linkedRef, teams, speciesNames],
  );

  const shareLinkedMember = useMemo(
    () => resolveLinkedMember(shareLinkedRef),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shareLinkedRef, teams, speciesNames],
  );

  const viewingShare = expShareEnabled && activeSlot === "share";
  const activeEvs = viewingShare ? expShareEvs : evs;
  const activeTargets = viewingShare ? expShareTargets : targets;
  const activeLinkedMember = viewingShare
    ? shareLinkedMember
    : leadLinkedMember;
  const shareBonus: EvBonus = expSharePokerus ? 2 : 1;

  const commitSpreads = (
    nextLead: StatSpread,
    nextShare: StatSpread,
    action: string,
  ) => {
    setHistory((h) => [
      ...h.slice(-(MAX_HISTORY - 1)),
      { lead: evs, share: expShareEvs },
    ]);
    setEvs(nextLead);
    setExpShareEvs(nextShare);
    setLastAction(action);
    setSavedNoticeSlot(null);
  };

  const handleAddBaseYield = (baseYield: 1 | 2 | 3) => {
    const leadRes = applyEvGain(evs, { [stat]: baseYield }, bonus);
    const shareRes = expShareEnabled
      ? applyEvGain(expShareEvs, { [stat]: baseYield }, shareBonus)
      : { next: expShareEvs, added: {}, totalAdded: 0 };
    if (leadRes.totalAdded === 0 && shareRes.totalAdded === 0) return;
    const leadSummary = formatEvGainSummary(leadRes.added, STAT_SHORT);
    const shareSummary = formatEvGainSummary(shareRes.added, STAT_SHORT);
    let action: string;
    if (!expShareEnabled) {
      action = leadSummary;
    } else if (leadRes.totalAdded > 0 && shareRes.totalAdded > 0) {
      action =
        leadSummary === shareSummary
          ? `${leadSummary} each`
          : `${leadSummary} · Share ${shareSummary}`;
    } else if (leadRes.totalAdded > 0) {
      action = `Lead ${leadSummary}`;
    } else {
      action = `Share ${shareSummary}`;
    }
    commitSpreads(leadRes.next, shareRes.next, action);
  };

  const handleLogWildKo = (mon: EvSpotMon) => {
    const leadRes = applyEvGain(evs, mon.evs, bonus);
    const shareRes = expShareEnabled
      ? applyEvGain(expShareEvs, mon.evs, shareBonus)
      : { next: expShareEvs, added: {}, totalAdded: 0 };
    if (leadRes.totalAdded === 0 && shareRes.totalAdded === 0) return;
    const leadSummary = formatEvGainSummary(leadRes.added, STAT_SHORT);
    const shareSummary = formatEvGainSummary(shareRes.added, STAT_SHORT);
    let detail: string;
    if (!expShareEnabled) {
      detail = leadSummary;
    } else if (leadRes.totalAdded > 0 && shareRes.totalAdded > 0) {
      detail =
        leadSummary === shareSummary
          ? `${leadSummary} each`
          : `${leadSummary} · Share ${shareSummary}`;
    } else if (leadRes.totalAdded > 0) {
      detail = `Lead ${leadSummary}`;
    } else {
      detail = `Share ${shareSummary}`;
    }
    commitSpreads(leadRes.next, shareRes.next, `${mon.name} (${detail})`);
  };

  const handleVitamin = () => {
    const { next, added } = applyVitamin(activeEvs, stat);
    if (added === 0) return;
    const prefix = viewingShare ? "Share: " : "";
    commitSpreads(
      viewingShare ? evs : next,
      viewingShare ? next : expShareEvs,
      `${prefix}${EV_VITAMIN_NAME[stat]} (+${added})`,
    );
  };

  const handleBerry = () => {
    const { next, removed } = applyEvBerry(activeEvs, stat);
    if (removed === 0) return;
    const prefix = viewingShare ? "Share: " : "";
    commitSpreads(
      viewingShare ? evs : next,
      viewingShare ? next : expShareEvs,
      `${prefix}${EV_BERRY_NAME[stat]} (−${removed})`,
    );
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1]!;
    setHistory((h) => h.slice(0, -1));
    setEvs(prev.lead);
    setExpShareEvs(prev.share);
    setLastAction("Undid last change");
    setSavedNoticeSlot(null);
  };

  const handleResetStat = () => {
    if (activeEvs[stat] === 0) return;
    const next = { ...activeEvs, [stat]: 0 };
    const prefix = viewingShare ? "Share: " : "";
    commitSpreads(
      viewingShare ? evs : next,
      viewingShare ? next : expShareEvs,
      `${prefix}Reset ${STAT_SHORT[stat]}`,
    );
  };

  const handleResetAll = () => {
    if (evTotal(activeEvs) === 0) return;
    const next = uniformSpread(0);
    const prefix = viewingShare ? "Share: " : "";
    commitSpreads(
      viewingShare ? evs : next,
      viewingShare ? next : expShareEvs,
      `${prefix}Reset all EVs`,
    );
  };

  const handleToggleExpShare = (enabled: boolean) => {
    setExpShareEnabled(enabled);
    if (enabled) {
      setActiveSlot("share");
    } else {
      setActiveSlot("lead");
    }
  };

  const handleSelectTeamMember = (choice: TeamMemberChoice) => {
    if (pickerTarget === "share") {
      setShareLinkedRef({ teamId: choice.teamId, slot: choice.slot });
      setExpShareEvs({ ...choice.member.evs });
      setActiveSlot("share");
      setLastAction(`Share: Loaded ${choice.pokemonName}`);
    } else {
      setLinkedRef({ teamId: choice.teamId, slot: choice.slot });
      setEvs({ ...choice.member.evs });
      setActiveSlot("lead");
      setLastAction(`Loaded ${choice.pokemonName}`);
    }
    setHistory([]);
    setSavedNoticeSlot(null);
    setCounterExpanded(true);
    setMemberPickerOpen(false);
  };

  const handleSaveToMember = () => {
    if (!activeLinkedMember) return;
    const { teamId, slot } = activeLinkedMember;
    const spreadToSave = { ...activeEvs };
    updateTeam(teamId, (t) => ({
      ...t,
      members: t.members.map((m, i) =>
        i === slot ? { ...m, evs: spreadToSave } : m,
      ),
    }));
    const slotKey: EvSlot = viewingShare ? "share" : "lead";
    setLastAction(`Saved to ${activeLinkedMember.pokemonName}`);
    setSavedNoticeSlot(slotKey);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSavedNoticeSlot(null), 1800);
  };

  const deferredStat = useDeferredValue(stat);
  const deferredMethod = useDeferredValue(method);
  const deferredPureOnly = useDeferredValue(pureOnly);

  const spots = useMemo(
    () =>
      ready
        ? getEvTrainingSpots(db, game, deferredStat, {
            pureOnly: deferredPureOnly,
            method: deferredMethod,
          })
        : [],
    [db, game, deferredStat, deferredPureOnly, deferredMethod, ready],
  );

  const listRef = useRef<FlatList<EvSpot>>(null);
  const counterBottomY = useRef(180);
  const [showPinnedCounter, setShowPinnedCounter] = useState(false);
  const pinnedProgress = useSharedValue(0);

  useEffect(() => {
    pinnedProgress.value = withTiming(showPinnedCounter ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    });
  }, [showPinnedCounter, pinnedProgress]);

  const pinnedBarStyle = useAnimatedStyle(() => ({
    opacity: pinnedProgress.value,
    transform: [{ translateY: (1 - pinnedProgress.value) * -14 }],
  }));

  const gameName = GAME_INFO[game].name;
  const remaining = remainingToTarget(evs, targets, deferredStat);
  const leadTotalEvs = evTotal(evs);
  const shareTotalEvs = evTotal(expShareEvs);
  const leadStatEvs = evs[stat];
  const leadStatTarget = targets[stat];
  const shareStatEvs = expShareEvs[stat];
  const shareStatTarget = expShareTargets[stat];
  const pinnedFill = Math.min(
    1,
    activeEvs[stat] / (activeTargets[stat] > 0 ? activeTargets[stat] : 252),
  );

  const pickerSelectedRef =
    pickerTarget === "share" ? shareLinkedRef : linkedRef;

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: "EV training" }} />

      {/* Compact live EV bar floating smoothly when scrolled past the counter card */}
      <Animated.View
        pointerEvents={showPinnedCounter ? "auto" : "none"}
        style={[
          pinnedBarStyle,
          {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 20,
            elevation: 3,
            shadowColor: "#000",
            shadowOpacity: 0.08,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
          },
        ]}
      >
        <View className="border-b border-line bg-surface">
          <View className="flex-row items-center gap-2.5 px-4 py-2.5">
            <Pressable
              onPress={() => {
                setCounterExpanded(true);
                listRef.current?.scrollToOffset({ offset: 0, animated: true });
              }}
              className="flex-1 flex-row items-center gap-2 active:opacity-70"
              accessibilityLabel="Scroll to Live EV counter"
            >
              {leadLinkedMember && (
                <Sprite id={leadLinkedMember.pokemonId} size={26} />
              )}
              <View className="flex-1 gap-0.5">
                <View className="flex-row items-center gap-2">
                  <Text
                    className="text-callout font-bold text-ink"
                    style={TABULAR}
                  >
                    {STAT_SHORT[stat]} {leadStatEvs}
                    {leadStatTarget > 0 ? ` / ${leadStatTarget}` : ""}
                  </Text>
                  {expShareEnabled ? (
                    <View className="flex-row items-center gap-1 rounded-full bg-sunken px-2 py-0.5">
                      {shareLinkedMember ? (
                        <Sprite id={shareLinkedMember.pokemonId} size={16} />
                      ) : (
                        <ItemIcon id={ITEM_EXP_SHARE} size={13} />
                      )}
                      <Text
                        className="text-micro font-semibold text-ink"
                        style={TABULAR}
                      >
                        {shareStatEvs}
                        {shareStatTarget > 0 ? `/${shareStatTarget}` : ""}
                      </Text>
                    </View>
                  ) : (
                    <Tag>{`${leadTotalEvs} / ${MAX_EV_TOTAL}`}</Tag>
                  )}
                </View>
                <Text
                  className="text-micro text-ink-muted"
                  numberOfLines={1}
                >
                  {lastAction ??
                    (expShareEnabled
                      ? `Lead ${leadTotalEvs}/${MAX_EV_TOTAL} · Share ${shareTotalEvs}/${MAX_EV_TOTAL}`
                      : leadLinkedMember
                        ? leadLinkedMember.pokemonName
                        : "Tap to expand Live EV counter")}
                </Text>
              </View>
            </Pressable>
            {history.length > 0 && (
              <Pressable
                onPress={handleUndo}
                hitSlop={6}
                className="h-8 flex-row items-center gap-1 rounded-full bg-sunken px-2.5 active:opacity-70"
              >
                <SymbolView
                  name={{
                    ios: "arrow.uturn.backward",
                    android: "undo",
                    web: "undo",
                  }}
                  tintColor={colors.ink}
                  size={13}
                />
                <Text className="text-caption font-semibold text-ink">
                  Undo
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => {
                setCounterExpanded(true);
                listRef.current?.scrollToOffset({ offset: 0, animated: true });
              }}
              hitSlop={8}
              aria-label="Expand Live EV counter"
              className="active:opacity-70"
            >
              <SymbolView
                name={{
                  ios: "chevron.down",
                  android: "expand_more",
                  web: "expand_more",
                }}
                tintColor={colors["ink-subtle"]}
                size={18}
              />
            </Pressable>
          </View>
          <View className="h-0.5 bg-sunken">
            <View
              className="h-full bg-accent"
              style={{ width: `${Math.round(pinnedFill * 100)}%` }}
            />
          </View>
        </View>
      </Animated.View>

      <FlatList
        ref={listRef}
        data={spots}
        keyExtractor={(s) => `${s.locationId}-${s.method}`}
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        windowSize={4}
        removeClippedSubviews
        scrollEventThrottle={32}
        onScroll={(e) => {
          const past = e.nativeEvent.contentOffset.y > counterBottomY.current;
          setShowPinnedCounter((prev) => (prev === past ? prev : past));
        }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="gap-3 pb-4 pt-2">
            <GamePicker />

            <View
              onLayout={(e) => {
                counterBottomY.current =
                  e.nativeEvent.layout.y + e.nativeEvent.layout.height;
              }}
            >
              <EvCounterCard
                stat={stat}
                onSelectStat={setStat}
                bonus={bonus}
                evs={activeEvs}
                targets={activeTargets}
                canUndo={history.length > 0}
                lastAction={lastAction}
                linkedMember={activeLinkedMember}
                hasTeamMembers={teamChoices.length > 0}
                expanded={counterExpanded}
                savedNotice={
                  savedNoticeSlot === (viewingShare ? "share" : "lead")
                }
                expShare={{
                  enabled: expShareEnabled,
                  activeSlot,
                  leadTotal: leadTotalEvs,
                  shareTotal: shareTotalEvs,
                  leadStatValue: leadStatEvs,
                  leadStatTarget,
                  shareStatValue: shareStatEvs,
                  shareStatTarget,
                  leadCanAdd:
                    leadStatEvs < MAX_EV && leadTotalEvs < MAX_EV_TOTAL,
                  shareCanAdd:
                    shareStatEvs < MAX_EV && shareTotalEvs < MAX_EV_TOTAL,
                  leadName: leadLinkedMember?.pokemonName,
                  shareName: shareLinkedMember?.pokemonName,
                  leadPokemonId: leadLinkedMember?.pokemonId,
                  sharePokemonId: shareLinkedMember?.pokemonId,
                  leadBonus: bonus,
                  pokerus: expSharePokerus,
                  onToggleEnabled: handleToggleExpShare,
                  onSelectSlot: setActiveSlot,
                  onTogglePokerus: setExpSharePokerus,
                }}
                onToggleExpanded={() => setCounterExpanded((v) => !v)}
                onAddBaseYield={handleAddBaseYield}
                onVitamin={handleVitamin}
                onBerry={handleBerry}
                onSetTarget={(s, v) => {
                  if (viewingShare) {
                    setExpShareTargets((t) => setEvTarget(t, s, v));
                  } else {
                    setTargets((t) => setEvTarget(t, s, v));
                  }
                }}
                onUndo={handleUndo}
                onResetStat={handleResetStat}
                onResetAll={handleResetAll}
                onPickTeamMember={() => {
                  setPickerTarget(viewingShare ? "share" : "lead");
                  setMemberPickerOpen(true);
                }}
                onUnlinkMember={() => {
                  if (viewingShare) {
                    setShareLinkedRef(null);
                  } else {
                    setLinkedRef(null);
                  }
                }}
                onSaveToMember={handleSaveToMember}
              />
            </View>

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
              excluded). Tap a Pokémon chip to count a KO, or tap a spot name
              for its full table.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View className="mb-3">
            <EvSpotCard
              spot={item}
              stat={deferredStat}
              bonus={bonus}
              remainingGoal={remaining > 0 ? remaining : 252}
              isCustomGoal={remaining > 0 && remaining !== 252}
              onLogKo={handleLogWildKo}
            />
          </View>
        )}
        ListEmptyComponent={
          ready ? (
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
          ) : undefined
        }
      />

      <TeamMemberPickerModal
        visible={memberPickerOpen}
        title={
          pickerTarget === "share"
            ? "Link Exp. Share Pokémon"
            : "Link team Pokémon"
        }
        subtitle={
          pickerTarget === "share"
            ? "Loads its current EVs into the Exp. Share slot so you can train and save them back."
            : "Loads its current EVs into the counter so you can train and save them back."
        }
        choices={teamChoices}
        selectedKey={
          pickerSelectedRef
            ? `${pickerSelectedRef.teamId}:${pickerSelectedRef.slot}`
            : null
        }
        onSelect={handleSelectTeamMember}
        onClose={() => setMemberPickerOpen(false)}
      />
    </View>
  );
}

const EvSpotCard = memo(function EvSpotCard({
  spot,
  stat,
  bonus,
  remainingGoal,
  isCustomGoal,
  onLogKo,
}: {
  spot: EvSpot;
  stat: Stat;
  bonus: EvBonus;
  remainingGoal: number;
  isCustomGoal: boolean;
  onLogKo: (mon: EvSpotMon) => void;
}) {
  const scaledExpected = spot.expectedEvs * bonus;
  const encounters = encountersForEvs(spot.expectedEvs, bonus, remainingGoal);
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
    <Card className="gap-2.5 p-4">
      <Link
        href={{ pathname: "/places/[id]", params: { id: spot.locationId } }}
        asChild
      >
        <Pressable className="flex-row items-center gap-3 active:opacity-60">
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
        </Pressable>
      </Link>

      <View className="flex-row flex-wrap gap-1.5">
        {spot.isPure ? (
          <Tag>100% pure · no unwanted EVs</Tag>
        ) : (
          <Tag>{`${spot.pureChance}% pure`}</Tag>
        )}
        <Tag>
          {spot.isPure
            ? isCustomGoal
              ? `${encounters} KOs left`
              : `${encounters} KOs for 252`
            : isCustomGoal
              ? `~${encounters} enc. left`
              : `~${encounters} enc. for 252`}
        </Tag>
      </View>

      <View className="flex-row flex-wrap gap-1.5 pt-0.5">
        {spot.mons.map((m) => {
          const isPureMon = m.targetEvs > 0 && m.otherEvs === 0;
          const isMixedMon = m.targetEvs > 0 && m.otherEvs > 0;
          const canTap = m.targetEvs > 0;
          return (
            <Pressable
              key={m.pokemonId}
              disabled={!canTap}
              onPress={() => onLogKo(m)}
              accessibilityRole={canTap ? "button" : undefined}
              accessibilityLabel={
                canTap
                  ? `Count ${m.name} KO for +${m.targetEvs * bonus} ${STAT_NAME[stat]} EVs`
                  : undefined
              }
              className={`flex-row items-center gap-1 rounded-tile bg-sunken py-0.5 pl-1 pr-2 ${
                canTap ? "active:opacity-60" : "opacity-45"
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
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
});
