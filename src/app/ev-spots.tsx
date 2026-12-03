import { Link, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { EvCounterCard, type LinkedEvMember } from "@/components/ev-counter";
import { GamePicker } from "@/components/game-picker";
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
import { evTotal } from "@/lib/teams";
import { useCurrentGame } from "@/state/current-game";
import { useTeams } from "@/state/teams";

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

  const [evs, setEvs] = useState<StatSpread>(() =>
    initialLinked ? { ...initialLinked.evs } : initialPersisted.evs,
  );
  const [targets, setTargets] = useState<StatSpread>(initialPersisted.targets);
  const [history, setHistory] = useState<StatSpread[]>([]);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [counterExpanded, setCounterExpanded] = useState<boolean>(
    () => Boolean(initialLinked) || evTotal(initialPersisted.evs) > 0,
  );
  const [linkedRef, setLinkedRef] = useState<{
    teamId: string;
    slot: number;
  } | null>(() =>
    initialLinked
      ? { teamId: initialLinked.teamId, slot: initialLinked.slot }
      : null,
  );
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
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
      serializeEvCounterState({ evs, targets, bonus }),
    );
  }, [evs, targets, bonus]);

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

  const linkedMember: LinkedEvMember | null = useMemo(() => {
    if (!linkedRef) return null;
    const t = teams.find((x) => x.id === linkedRef.teamId);
    const m = t?.members[linkedRef.slot];
    if (!t || !m) return null;
    return {
      teamId: t.id,
      teamName: t.name,
      slot: linkedRef.slot,
      pokemonId: m.pokemonId,
      pokemonName: speciesNames.get(m.pokemonId) ?? `#${m.pokemonId}`,
      savedEvs: m.evs,
    };
  }, [linkedRef, teams, speciesNames]);

  const commitEvs = (next: StatSpread, action: string) => {
    setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), evs]);
    setEvs(next);
    setLastAction(action);
    setSavedNotice(false);
  };

  const handleAddBaseYield = (baseYield: 1 | 2 | 3) => {
    const { next, added, totalAdded } = applyEvGain(
      evs,
      { [stat]: baseYield },
      bonus,
    );
    if (totalAdded === 0) return;
    commitEvs(next, formatEvGainSummary(added, STAT_SHORT));
  };

  const handleLogWildKo = (mon: EvSpotMon) => {
    const { next, added, totalAdded } = applyEvGain(evs, mon.evs, bonus);
    if (totalAdded === 0) return;
    const summary = formatEvGainSummary(added, STAT_SHORT);
    commitEvs(next, `${mon.name} (${summary})`);
  };

  const handleVitamin = () => {
    const { next, added } = applyVitamin(evs, stat);
    if (added === 0) return;
    commitEvs(next, `${EV_VITAMIN_NAME[stat]} (+${added})`);
  };

  const handleBerry = () => {
    const { next, removed } = applyEvBerry(evs, stat);
    if (removed === 0) return;
    commitEvs(next, `${EV_BERRY_NAME[stat]} (−${removed})`);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1]!;
    setHistory((h) => h.slice(0, -1));
    setEvs(prev);
    setLastAction("Undid last change");
    setSavedNotice(false);
  };

  const handleResetStat = () => {
    if (evs[stat] === 0) return;
    commitEvs({ ...evs, [stat]: 0 }, `Reset ${STAT_SHORT[stat]}`);
  };

  const handleResetAll = () => {
    if (evTotal(evs) === 0) return;
    commitEvs(uniformSpread(0), "Reset all EVs");
  };

  const handleSelectTeamMember = (choice: TeamMemberChoice) => {
    setLinkedRef({ teamId: choice.teamId, slot: choice.slot });
    setHistory([]);
    setEvs({ ...choice.member.evs });
    setLastAction(`Loaded ${choice.pokemonName}`);
    setSavedNotice(false);
    setCounterExpanded(true);
    setMemberPickerOpen(false);
  };

  const handleSaveToMember = () => {
    if (!linkedMember) return;
    const { teamId, slot } = linkedMember;
    updateTeam(teamId, (t) => ({
      ...t,
      members: t.members.map((m, i) =>
        i === slot ? { ...m, evs: { ...evs } } : m,
      ),
    }));
    setLastAction(`Saved to ${linkedMember.pokemonName}`);
    setSavedNotice(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSavedNotice(false), 1800);
  };

  const spots = useMemo(
    () => (ready ? getEvTrainingSpots(db, game, stat, { pureOnly, method }) : []),
    [db, game, stat, pureOnly, method, ready],
  );

  const gameName = GAME_INFO[game].name;
  const remaining = remainingToTarget(evs, targets, stat);

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: "EV training" }} />
      <FlatList
        data={spots}
        keyExtractor={(s) => `${s.locationId}-${s.method}`}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        windowSize={5}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="gap-3 pb-4 pt-2">
            <GamePicker />

            <EvCounterCard
              stat={stat}
              onSelectStat={setStat}
              bonus={bonus}
              evs={evs}
              targets={targets}
              canUndo={history.length > 0}
              lastAction={lastAction}
              linkedMember={linkedMember}
              hasTeamMembers={teamChoices.length > 0}
              expanded={counterExpanded}
              savedNotice={savedNotice}
              onToggleExpanded={() => setCounterExpanded((v) => !v)}
              onAddBaseYield={handleAddBaseYield}
              onVitamin={handleVitamin}
              onBerry={handleBerry}
              onSetTarget={(s, v) => setTargets((t) => setEvTarget(t, s, v))}
              onUndo={handleUndo}
              onResetStat={handleResetStat}
              onResetAll={handleResetAll}
              onPickTeamMember={() => setMemberPickerOpen(true)}
              onUnlinkMember={() => setLinkedRef(null)}
              onSaveToMember={handleSaveToMember}
            />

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
              excluded). Tap a Pokémon chip to log a KO, or tap a spot name for
              its full table.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View className="mb-3">
            <EvSpotCard
              spot={item}
              stat={stat}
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
        title="Link team Pokémon"
        subtitle="Loads its current EVs into the counter so you can train and save them back."
        choices={teamChoices}
        selectedKey={linkedRef ? `${linkedRef.teamId}:${linkedRef.slot}` : null}
        onSelect={handleSelectTeamMember}
        onClose={() => setMemberPickerOpen(false)}
      />
    </View>
  );
}

function EvSpotCard({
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
                  ? `Log ${m.name} KO for +${m.targetEvs * bonus} ${STAT_NAME[stat]} EVs`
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
}
