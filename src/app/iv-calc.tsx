import { Link, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Sprite } from "@/components/sprite";
import {
  TeamMemberPickerModal,
  type TeamMemberChoice,
} from "@/components/teams/member-picker-modal";
import { TypeBadge, TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  Label,
  SearchField,
  SectionTitle,
  Stepper,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import { getPokemonDetail } from "@/db/queries";
import type { PokemonType, Stat } from "@/db/schema";
import { listNatures, listSpecies } from "@/db/team-queries";
import type { BreederGender } from "@/lib/breeding-goals";
import {
  calculateIvRanges,
  defaultBreederGender,
  detectPerfectIvs,
  formatIvSet,
  HIDDEN_POWER_TYPES,
  isFixedGenderRatio,
  JUDGE_TIERS,
  resolveCalculatedIvs,
  statBoundsAt,
  type JudgeTier,
  type StatSnapshot,
} from "@/lib/iv-calc";
import { titleCase } from "@/lib/pokemon-format";
import {
  DISPLAY_STATS,
  natureTone,
  STAT_NAME,
  STAT_SHORT,
  TONE_TEXT,
} from "@/lib/stat-labels";
import { uniformSpread, type StatSpread } from "@/lib/stats";
import { natureEffect } from "@/lib/team-labels";
import { evTotal } from "@/lib/teams";
import { useBreedingGoals } from "@/state/breeding-goals";
import { useCurrentGame } from "@/state/current-game";
import { useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

type SnapshotDraft = {
  id: number;
  level: number;
  /** Raw string inputs so typing/deleting digits never fights the cursor. */
  stats: Record<Stat, string>;
  evs: StatSpread;
};

const EMPTY_STAT_STRINGS: Record<Stat, string> = {
  hp: "",
  attack: "",
  defense: "",
  spAttack: "",
  spDefense: "",
  speed: "",
};

function makeSnapshot(
  id: number,
  level: number,
  evs?: StatSpread,
): SnapshotDraft {
  return {
    id,
    level: Math.max(1, Math.min(100, level)),
    stats: { ...EMPTY_STAT_STRINGS },
    evs: evs ? { ...evs } : uniformSpread(0),
  };
}

function parseOptionalInt(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
}

/**
 * Gen 3 IV & Hidden Power calculator. Supports multi-level Rare Candy
 * narrowing, optional EVs, known Hidden Power type filtering (e.g. Kecleon),
 * and Emerald's Battle Frontier Stats Judge constraints.
 */
export default function IvCalcScreen() {
  const params = useLocalSearchParams<{
    pokemon?: string;
    level?: string;
    nature?: string;
    team?: string;
    slot?: string;
  }>();
  const db = useDb();
  const { game } = useCurrentGame();
  const { teams, updateTeam } = useTeams();
  const { addBreeder } = useBreedingGoals();
  const colors = useColors();

  const allSpecies = useMemo(() => listSpecies(db), [db]);
  const allNatures = useMemo(() => listNatures(db), [db]);
  const speciesNames = useMemo(
    () => new Map(allSpecies.map((s) => [s.id, s.name])),
    [allSpecies],
  );

  // If opened from a saved team member (?team=...&slot=...), link it and pre-load its EVs.
  const initialLinked = useMemo(() => {
    if (!params.team || params.slot === undefined) return null;
    const slotNum = Number(params.slot);
    if (!Number.isInteger(slotNum) || slotNum < 0) return null;
    const t = teams.find((x) => x.id === params.team);
    const m = t?.members[slotNum];
    if (!t || !m) return null;
    return { teamId: t.id, slot: slotNum, member: m };
    // Only evaluate initial route link once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialPokemonId = useMemo(() => {
    const n = Number(params.pokemon);
    return n >= 1 && n <= 386 ? n : (initialLinked?.member.pokemonId ?? 381);
  }, [params.pokemon, initialLinked]);

  const initialNatureId = useMemo(() => {
    const n = Number(params.nature);
    if (allNatures.some((nat) => nat.id === n)) return n;
    if (initialLinked) return initialLinked.member.natureId;
    return (
      allNatures.find((nat) => nat.name === "Hardy")?.id ?? allNatures[0]!.id
    );
  }, [params.nature, allNatures, initialLinked]);

  const initialLevel = useMemo(() => {
    const n = Number(params.level);
    if (Number.isFinite(n) && n >= 1 && n <= 100) return Math.floor(n);
    return initialLinked?.member.level ?? 50;
  }, [params.level, initialLinked]);

  const [speciesId, setSpeciesId] = useState(initialPokemonId);
  const [natureId, setNatureId] = useState(initialNatureId);
  const [nextId, setNextId] = useState(2);
  const [snapshots, setSnapshots] = useState<SnapshotDraft[]>(() => [
    makeSnapshot(1, initialLevel, initialLinked?.member.evs),
  ]);
  const [showEvs, setShowEvs] = useState(() =>
    Boolean(initialLinked && evTotal(initialLinked.member.evs) > 0),
  );
  const [showFilters, setShowFilters] = useState(false);
  const [knownHpType, setKnownHpType] = useState<PokemonType | null>(null);
  const [judgeStat, setJudgeStat] = useState<Stat | null>(null);
  const [judgeTier, setJudgeTier] = useState<JudgeTier | null>(null);
  const [picker, setPicker] = useState<"species" | "nature" | "member" | null>(
    null,
  );
  const [linkedRef, setLinkedRef] = useState<{
    teamId: string;
    slot: number;
  } | null>(() =>
    initialLinked
      ? { teamId: initialLinked.teamId, slot: initialLinked.slot }
      : null,
  );
  const [chosenGender, setChosenGender] = useState<"male" | "female">("male");
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);
  const [savedBreederNotice, setSavedBreederNotice] = useState(false);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  const detail = useMemo(
    () => getPokemonDetail(db, speciesId, game),
    [db, speciesId, game],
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
    // Sort matching species first so it's 1 tap away.
    return out.sort(
      (a, b) =>
        Number(b.member.pokemonId === speciesId) -
        Number(a.member.pokemonId === speciesId),
    );
  }, [teams, speciesNames, speciesId]);

  const linkedChoice = useMemo(() => {
    if (!linkedRef) return null;
    return (
      teamChoices.find(
        (c) => c.teamId === linkedRef.teamId && c.slot === linkedRef.slot,
      ) ?? null
    );
  }, [linkedRef, teamChoices]);
  const nature = useMemo(
    () => allNatures.find((n) => n.id === natureId) ?? allNatures[0]!,
    [allNatures, natureId],
  );

  const parsedSnapshots: StatSnapshot[] = useMemo(
    () =>
      snapshots.map((s) => ({
        level: s.level,
        stats: {
          hp: parseOptionalInt(s.stats.hp),
          attack: parseOptionalInt(s.stats.attack),
          defense: parseOptionalInt(s.stats.defense),
          spAttack: parseOptionalInt(s.stats.spAttack),
          spDefense: parseOptionalInt(s.stats.spDefense),
          speed: parseOptionalInt(s.stats.speed),
        },
        evs: showEvs ? s.evs : uniformSpread(0),
      })),
    [snapshots, showEvs],
  );

  const result = useMemo(() => {
    if (!detail) return null;
    return calculateIvRanges({
      base: detail.baseStats,
      nature,
      snapshots: parsedSnapshots,
      hiddenPowerType: knownHpType,
      judge:
        judgeStat || judgeTier
          ? { bestStat: judgeStat, tier: judgeTier }
          : null,
    });
  }, [detail, nature, parsedSnapshots, knownHpType, judgeStat, judgeTier]);

  const updateSnapshot = (
    id: number,
    updater: (s: SnapshotDraft) => SnapshotDraft,
  ) => {
    setSnapshots((list) => list.map((s) => (s.id === id ? updater(s) : s)));
    setSavedBreederNotice(false);
  };

  const addSnapshot = () => {
    const last = snapshots[snapshots.length - 1]!;
    const lvl = Math.min(100, last.level + 1);
    setSnapshots((list) => [...list, makeSnapshot(nextId, lvl, last.evs)]);
    setNextId((n) => n + 1);
  };

  const clearStats = () => {
    setSnapshots([makeSnapshot(nextId, snapshots[0]?.level ?? 50)]);
    setNextId((n) => n + 1);
    setKnownHpType(null);
    setJudgeStat(null);
    setJudgeTier(null);
    setSavedBreederNotice(false);
    setAppliedNotice(null);
  };

  const activeFilterCount =
    (knownHpType ? 1 : 0) + (judgeStat || judgeTier ? 1 : 0);

  if (!detail || !result) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "IV calculator" }} />
        <Text className="text-body text-ink-muted">Pokémon not found.</Text>
      </View>
    );
  }

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: "IV calculator" }} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-4 px-4 pb-12 pt-2"
      >
        {/* Species & Nature */}
        <Card>
          <Pressable
            onPress={() => setPicker("species")}
            className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
          >
            <Sprite id={detail.id} size={48} />
            <View className="flex-1 gap-0.5">
              <Text className="text-body font-bold text-ink">
                {detail.name}
                {detail.formName ? ` · ${detail.formName}` : ""}
              </Text>
              <View className="flex-row items-center gap-1.5">
                <TypeDot type={detail.type1} size={16} />
                {detail.type2 && <TypeDot type={detail.type2} size={16} />}
                <Text className="text-caption text-ink-subtle">
                  Tap to change Pokémon
                </Text>
              </View>
            </View>
            <Chevron />
          </Pressable>
          <Divider className="ml-4" />
          <Pressable
            onPress={() => setPicker("nature")}
            className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
          >
            <Text className="text-body text-ink-muted">Nature</Text>
            <View className="flex-1 items-end">
              <Text className="text-body font-semibold text-ink">
                {nature.name}
              </Text>
              <Text className="text-caption text-ink-subtle">
                {natureEffect(nature)}
              </Text>
            </View>
            <Chevron />
          </Pressable>
        </Card>

        {/* Controls row: EVs toggle & Clear */}
        <View className="flex-row items-center justify-between gap-2 px-1">
          <Pressable
            onPress={() => setShowEvs((v) => !v)}
            role="switch"
            aria-checked={showEvs}
            className={`h-9 flex-row items-center rounded-full px-3.5 active:opacity-60 ${
              showEvs ? "bg-ink" : "bg-surface"
            }`}
          >
            <Text
              className={`text-caption font-semibold ${
                showEvs ? "text-canvas" : "text-ink"
              }`}
            >
              Include EVs
            </Text>
          </Pressable>
          <Pressable
            onPress={clearStats}
            className="h-9 justify-center px-2 active:opacity-60"
          >
            <Text className="text-callout font-semibold text-accent">
              Clear stats
            </Text>
          </Pressable>
        </View>

        {/* Observed stat snapshots */}
        {snapshots.map((snap, snapIndex) => (
          <Card key={snap.id} className="gap-3 p-4">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-callout font-bold text-ink">
                {snapshots.length > 1
                  ? `Level check #${snapIndex + 1}`
                  : "Observed stats"}
              </Text>
              {snapshots.length > 1 && (
                <Pressable
                  onPress={() =>
                    setSnapshots((list) =>
                      list.filter((item) => item.id !== snap.id),
                    )
                  }
                  hitSlop={8}
                  className="active:opacity-60"
                >
                  <Text className="text-caption font-semibold text-red-500">
                    Remove
                  </Text>
                </Pressable>
              )}
            </View>

            <Stepper
              label="Level"
              value={snap.level}
              min={1}
              max={100}
              big={10}
              onChange={(level) =>
                updateSnapshot(snap.id, (s) => ({ ...s, level }))
              }
            />

            <Divider />

            <View className="flex-row items-center gap-2">
              <Label className="w-10">Stat</Label>
              <Label className="flex-1 text-center">Observed</Label>
              {showEvs && <Label className="w-[56px] text-center">EVs</Label>}
              <Label className="w-[74px] text-right">IV range</Label>
            </View>

            {DISPLAY_STATS.map((stat) => {
              const tone = natureTone(stat, nature);
              const bounds = statBoundsAt(
                stat,
                detail.baseStats[stat],
                snap.level,
                showEvs ? snap.evs[stat] : 0,
                nature,
              );
              const ivRes = result.byStat[stat];
              const isInvalid = ivRes.possible.length === 0;
              const isExact = ivRes.possible.length === 1;
              const ivText =
                !ivRes.entered && !knownHpType && !judgeStat && !judgeTier
                  ? "0–31"
                  : formatIvSet(ivRes.possible);

              return (
                <View key={stat} className="flex-row items-center gap-2">
                  <Text
                    className={`w-10 text-callout font-medium ${TONE_TEXT[tone ?? "none"]}`}
                  >
                    {STAT_SHORT[stat]}
                  </Text>
                  <TextInput
                    className="h-10 min-w-[76px] flex-1 rounded-[9px] bg-sunken text-center text-callout font-semibold text-ink outline-none"
                    style={[
                      TABULAR,
                      {
                        paddingVertical: 0,
                        paddingHorizontal: 6,
                        includeFontPadding: false,
                        textAlignVertical: "center",
                      },
                    ]}
                    keyboardType="number-pad"
                    maxLength={3}
                    placeholder={`${bounds.min}–${bounds.max}`}
                    placeholderTextColor={colors["ink-subtle"]}
                    value={snap.stats[stat]}
                    onChangeText={(text) => {
                      const digits = text.replace(/[^0-9]/g, "");
                      updateSnapshot(snap.id, (s) => ({
                        ...s,
                        stats: { ...s.stats, [stat]: digits },
                      }));
                    }}
                    accessibilityLabel={`${STAT_NAME[stat]} at Lv ${snap.level}`}
                  />
                  {showEvs && (
                    <TextInput
                      className="h-10 w-[56px] rounded-[9px] bg-sunken text-center text-callout font-semibold text-ink outline-none"
                      style={[
                        TABULAR,
                        {
                          paddingVertical: 0,
                          paddingHorizontal: 4,
                          includeFontPadding: false,
                          textAlignVertical: "center",
                        },
                      ]}
                      keyboardType="number-pad"
                      maxLength={3}
                      placeholder="0"
                      placeholderTextColor={colors["ink-subtle"]}
                      value={snap.evs[stat] === 0 ? "" : String(snap.evs[stat])}
                      onChangeText={(text) => {
                        const n = Math.min(
                          255,
                          Math.max(0, Number(text.replace(/[^0-9]/g, "")) || 0),
                        );
                        updateSnapshot(snap.id, (s) => ({
                          ...s,
                          evs: { ...s.evs, [stat]: n },
                        }));
                      }}
                      accessibilityLabel={`${STAT_NAME[stat]} EVs`}
                    />
                  )}
                  <Text
                    className={`w-[74px] text-right text-callout font-bold ${
                      isInvalid
                        ? "text-red-500"
                        : isExact
                          ? "text-accent"
                          : ivRes.entered
                            ? "text-ink"
                            : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {ivText}
                  </Text>
                </View>
              );
            })}
          </Card>
        ))}

        {/* Add another Rare Candy level snapshot */}
        <Pressable
          onPress={addSnapshot}
          role="button"
          className="h-11 flex-row items-center justify-center gap-1.5 rounded-tile border border-dashed border-ink-subtle/50 active:opacity-60"
        >
          <SymbolView
            name={{ ios: "plus", android: "add", web: "add" }}
            tintColor={colors.accent}
            size={18}
          />
          <Text className="text-callout font-semibold text-accent">
            Add another level (Rare Candy)
          </Text>
        </Pressable>

        {/* Hidden Power readout */}
        <View className="gap-2">
          <SectionTitle>Hidden Power</SectionTitle>
          <Card className="gap-2.5 p-4">
            {result.hasConflict ? (
              <Text className="text-callout font-medium text-red-500">
                Impossible stat combination — double-check level, nature, EVs,
                or narrowing filters.
              </Text>
            ) : result.hiddenPowers.length === 1 ? (
              <View className="flex-row items-center gap-3">
                <TypeBadge type={result.hiddenPowers[0]!.type} />
                <View className="flex-1">
                  <Text
                    className="text-headline font-bold text-ink"
                    style={TABULAR}
                  >
                    Power{" "}
                    {result.hiddenPowers[0]!.minPower ===
                    result.hiddenPowers[0]!.maxPower
                      ? result.hiddenPowers[0]!.minPower
                      : `${result.hiddenPowers[0]!.minPower}–${result.hiddenPowers[0]!.maxPower}`}
                  </Text>
                  <Text className="text-caption text-ink-muted">
                    Exact type determined from your IVs
                  </Text>
                </View>
              </View>
            ) : result.hiddenPowers.length <= 8 ? (
              <View className="gap-2">
                <Text className="text-caption text-ink-muted">
                  Possible Hidden Power types ({result.hiddenPowers.length}):
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {result.hiddenPowers.map((hp) => (
                    <View
                      key={hp.type}
                      className="flex-row items-center gap-1.5 rounded-tile bg-sunken px-2.5 py-1"
                    >
                      <TypeDot type={hp.type} size={18} />
                      <Text className="text-caption font-semibold text-ink">
                        {titleCase(hp.type)}
                      </Text>
                      <Text
                        className="text-micro font-medium text-ink-subtle"
                        style={TABULAR}
                      >
                        {hp.minPower === hp.maxPower
                          ? hp.minPower
                          : `${hp.minPower}–${hp.maxPower}`}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <Text className="text-callout text-ink-muted">
                Enter stats (or add another level) to narrow down Hidden Power
                type and power.
              </Text>
            )}
          </Card>
        </View>

        {/* Save shortcuts: Apply to Team Member & Save to 31-IV Breeder Box */}
        {(() => {
          const hasAnyNarrowed = DISPLAY_STATS.some(
            (s) =>
              result.byStat[s].entered || result.byStat[s].possible.length < 32,
          );
          if (result.hasConflict || !hasAnyNarrowed) return null;

          const resolved = resolveCalculatedIvs(
            result,
            linkedChoice?.member.ivs,
          );
          const perfect = detectPerfectIvs(result);
          const breederStats =
            perfect.confirmed.length > 0 ? perfect.confirmed : perfect.possible;
          const fixedGender = isFixedGenderRatio(detail.genderRatio);
          const breederGender: BreederGender = fixedGender
            ? defaultBreederGender(detail.genderRatio)
            : chosenGender;
          const genderLabel =
            breederGender === "genderless"
              ? "Genderless"
              : breederGender === "female"
                ? "Female"
                : "Male";

          const applyToChoice = (choice: TeamMemberChoice) => {
            const next = resolveCalculatedIvs(result, choice.member.ivs);
            updateTeam(choice.teamId, (t) => ({
              ...t,
              members: t.members.map((m, i) =>
                i === choice.slot ? { ...m, ivs: next.ivs } : m,
              ),
            }));
            setAppliedNotice(`Applied to ${choice.pokemonName}`);
            if (noticeTimer.current) clearTimeout(noticeTimer.current);
            noticeTimer.current = setTimeout(
              () => setAppliedNotice(null),
              2400,
            );
          };

          const handleSaveBreeder = () => {
            if (breederStats.length === 0) return;
            addBreeder({
              pokemonId: detail.id,
              gender: breederGender,
              perfectIvs: breederStats,
              natureId,
              note: "",
            });
            setSavedBreederNotice(true);
          };

          return (
            <View className="gap-2">
              <SectionTitle>Save result</SectionTitle>
              <Card>
                {/* Apply IVs to a saved team member */}
                <View className="gap-2.5 p-4">
                  <View className="flex-row items-center justify-between gap-2">
                    <Label>Team member</Label>
                    {linkedChoice && teamChoices.length > 1 && (
                      <Pressable
                        onPress={() => setPicker("member")}
                        hitSlop={6}
                      >
                        <Text className="text-caption font-semibold text-accent">
                          Switch
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  {linkedChoice ? (
                    <View className="gap-2">
                      <View className="flex-row items-center gap-3">
                        <Sprite id={linkedChoice.member.pokemonId} size={36} />
                        <View className="flex-1 gap-0.5">
                          <Text
                            className="text-body font-semibold text-ink"
                            numberOfLines={1}
                          >
                            {linkedChoice.pokemonName}
                          </Text>
                          <Text
                            className="text-caption text-ink-muted"
                            numberOfLines={1}
                          >
                            {linkedChoice.teamName} ·{" "}
                            {resolved.approximatedStats.length === 0
                              ? `${resolved.exactStats.length} exact IV${resolved.exactStats.length === 1 ? "" : "s"}`
                              : `${resolved.exactStats.length} exact, ${resolved.approximatedStats.length} midpoint`}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => applyToChoice(linkedChoice)}
                          className="h-9 items-center justify-center rounded-full bg-accent px-3.5 active:opacity-70"
                        >
                          <Text className="text-caption font-semibold text-on-accent">
                            {appliedNotice ? "Applied" : "Apply IVs"}
                          </Text>
                        </Pressable>
                      </View>
                      {appliedNotice && (
                        <Text className="text-caption font-medium text-accent">
                          {appliedNotice}
                        </Text>
                      )}
                    </View>
                  ) : teamChoices.length > 0 ? (
                    <Pressable
                      onPress={() => setPicker("member")}
                      className="flex-row items-center justify-between rounded-tile bg-sunken px-3.5 py-2.5 active:opacity-70"
                    >
                      <Text className="text-callout font-medium text-ink">
                        Apply IVs to a saved team Pokémon
                      </Text>
                      <Text className="text-callout font-semibold text-accent">
                        Choose
                      </Text>
                    </Pressable>
                  ) : (
                    <Text className="text-caption text-ink-muted">
                      Create a team in the Teams tab to apply calculated IVs
                      directly to a member.
                    </Text>
                  )}
                </View>

                <Divider className="ml-4" />

                {/* Save to 31-IV Breeder Box */}
                <View className="gap-2.5 p-4">
                  <View className="flex-row items-center justify-between gap-2">
                    <Label>31-IV Breeder Box</Label>
                    {savedBreederNotice && (
                      <Link href="/breeding" asChild>
                        <Pressable hitSlop={6}>
                          <Text className="text-caption font-semibold text-accent">
                            Open Breeding
                          </Text>
                        </Pressable>
                      </Link>
                    )}
                  </View>

                  {breederStats.length > 0 ? (
                    <View className="gap-2.5">
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        {breederStats.map((s) => (
                          <Tag key={s}>
                            {`${STAT_SHORT[s]} 31${
                              perfect.confirmed.includes(s) ? "" : "?"
                            }`}
                          </Tag>
                        ))}
                        <Tag>{nature.name}</Tag>
                      </View>

                      <View className="flex-row items-center justify-between gap-2">
                        {fixedGender ? (
                          <Text className="text-caption text-ink-muted">
                            Gender: {genderLabel}
                          </Text>
                        ) : (
                          <View className="flex-row items-center gap-1.5">
                            {(["male", "female"] as const).map((g) => {
                              const on = breederGender === g;
                              return (
                                <Pressable
                                  key={g}
                                  onPress={() => {
                                    setChosenGender(g);
                                    setSavedBreederNotice(false);
                                  }}
                                  className={`rounded-full px-3 py-1 active:opacity-60 ${
                                    on ? "bg-ink" : "bg-sunken"
                                  }`}
                                >
                                  <Text
                                    className={`text-caption font-semibold ${
                                      on ? "text-canvas" : "text-ink"
                                    }`}
                                  >
                                    {g === "male" ? "Male ♂" : "Female ♀"}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        )}

                        <Pressable
                          onPress={handleSaveBreeder}
                          disabled={savedBreederNotice}
                          className={`h-9 items-center justify-center rounded-full px-3.5 active:opacity-70 ${
                            savedBreederNotice ? "bg-sunken" : "bg-accent"
                          }`}
                        >
                          <Text
                            className={`text-caption font-semibold ${
                              savedBreederNotice
                                ? "text-ink-muted"
                                : "text-on-accent"
                            }`}
                          >
                            {savedBreederNotice
                              ? "Saved to Box"
                              : "Add to 31-IV Box"}
                          </Text>
                        </Pressable>
                      </View>

                      {perfect.confirmed.length === 0 && (
                        <Text className="text-micro text-ink-subtle">
                          31 IV is possible (not yet exact) — verify with a Rare
                          Candy or Emerald Stats Judge if unsure.
                        </Text>
                      )}
                    </View>
                  ) : (
                    <Text className="text-caption text-ink-muted">
                      Narrow any stat to 31 IV to save {detail.name} straight to
                      your 31-IV Breeder Box.
                    </Text>
                  )}
                </View>
              </Card>
            </View>
          );
        })()}

        {/* Optional narrowing filters: Known HP type + Emerald Stats Judge */}
        <Card>
          <Pressable
            onPress={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className="flex-row items-center justify-between gap-2 px-4 py-3.5 active:bg-sunken"
          >
            <View className="flex-1 gap-0.5">
              <View className="flex-row items-center gap-2">
                <Text className="text-body font-semibold text-ink">
                  Narrow further
                </Text>
                {activeFilterCount > 0 && (
                  <Tag>{`${activeFilterCount} active`}</Tag>
                )}
              </View>
              <Text className="text-caption text-ink-muted">
                Known Hidden Power type or Emerald Stats Judge
              </Text>
            </View>
            <SymbolView
              name={{
                ios: showFilters ? "chevron.up" : "chevron.down",
                android: showFilters ? "expand_less" : "expand_more",
                web: showFilters ? "expand_less" : "expand_more",
              }}
              tintColor={colors["ink-subtle"]}
              size={20}
            />
          </Pressable>

          {showFilters && (
            <View className="gap-4 px-4 pb-4">
              <Divider />

              {/* Known Hidden Power type (e.g. from Kecleon) */}
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Label>Known Hidden Power type</Label>
                  {knownHpType && (
                    <Pressable onPress={() => setKnownHpType(null)}>
                      <Text className="text-caption font-semibold text-accent">
                        Clear
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View className="flex-row flex-wrap gap-1.5">
                  {HIDDEN_POWER_TYPES.map((type) => {
                    const on = knownHpType === type;
                    return (
                      <Pressable
                        key={type}
                        onPress={() => setKnownHpType(on ? null : type)}
                        className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 active:opacity-60 ${
                          on ? "bg-ink" : "bg-sunken"
                        }`}
                      >
                        <TypeDot type={type} size={16} />
                        <Text
                          className={`text-caption font-semibold ${
                            on ? "text-canvas" : "text-ink"
                          }`}
                        >
                          {titleCase(type)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <Divider />

              {/* Emerald Battle Frontier Stats Judge */}
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Label>Emerald Stats Judge (best stat)</Label>
                  {(judgeStat || judgeTier) && (
                    <Pressable
                      onPress={() => {
                        setJudgeStat(null);
                        setJudgeTier(null);
                      }}
                    >
                      <Text className="text-caption font-semibold text-accent">
                        Clear
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View className="flex-row flex-wrap gap-1.5">
                  {DISPLAY_STATS.map((stat) => {
                    const on = judgeStat === stat;
                    return (
                      <Pressable
                        key={stat}
                        onPress={() => setJudgeStat(on ? null : stat)}
                        className={`rounded-full px-3 py-1.5 active:opacity-60 ${
                          on ? "bg-ink" : "bg-sunken"
                        }`}
                      >
                        <Text
                          className={`text-caption font-semibold ${
                            on ? "text-canvas" : "text-ink"
                          }`}
                        >
                          {STAT_SHORT[stat]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View className="flex-row flex-wrap gap-1.5">
                  {JUDGE_TIERS.map((t) => {
                    const on = judgeTier === t.tier;
                    return (
                      <Pressable
                        key={t.tier}
                        onPress={() => setJudgeTier(on ? null : t.tier)}
                        className={`rounded-full px-3 py-1.5 active:opacity-60 ${
                          on ? "bg-ink" : "bg-sunken"
                        }`}
                      >
                        <Text
                          className={`text-caption font-semibold ${
                            on ? "text-canvas" : "text-ink"
                          }`}
                        >
                          {t.label} ({t.range})
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          )}
        </Card>
      </ScrollView>

      {/* Species picker modal */}
      <SpeciesPickerModal
        visible={picker === "species"}
        species={allSpecies}
        onSelect={(id) => {
          setSpeciesId(id);
          setSavedBreederNotice(false);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />

      {/* Nature picker modal */}
      <NaturePickerModal
        visible={picker === "nature"}
        natures={allNatures}
        selectedId={natureId}
        onSelect={(id) => {
          setNatureId(id);
          setSavedBreederNotice(false);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />

      {/* Team member picker modal */}
      <TeamMemberPickerModal
        visible={picker === "member"}
        title="Choose team Pokémon"
        subtitle="Applies the narrowed IVs to this team member (untouched stats are kept)."
        choices={teamChoices}
        selectedKey={linkedRef ? `${linkedRef.teamId}:${linkedRef.slot}` : null}
        onSelect={(choice) => {
          setLinkedRef({ teamId: choice.teamId, slot: choice.slot });
          setAppliedNotice(null);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />
    </View>
  );
}

function SpeciesPickerModal({
  visible,
  species,
  onSelect,
  onClose,
}: {
  visible: boolean;
  species: ReturnType<typeof listSpecies>;
  onSelect: (id: number) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = q
    ? species.filter(
        (s) => s.name.toLowerCase().includes(q) || String(s.id) === q,
      )
    : species;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 bg-canvas"
        style={{ paddingTop: Math.max(16, insets.top) }}
      >
        <View className="flex-row items-center justify-between px-4 pb-3">
          <Text className="text-headline font-bold text-ink">
            Choose Pokémon
          </Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text className="text-body font-semibold text-accent">Done</Text>
          </Pressable>
        </View>
        <View className="px-4 pb-3">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Name or number"
            clearable
          />
        </View>
        <FlatList
          data={filtered}
          keyExtractor={(s) => String(s.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => {
                setQuery("");
                onSelect(item.id);
              }}
              className={`flex-row items-center gap-3 bg-surface px-3 py-2 active:bg-sunken ${
                index === 0 ? "rounded-t-card" : "border-t border-line"
              } ${index === filtered.length - 1 ? "rounded-b-card" : ""}`}
            >
              <Sprite id={item.id} size={40} />
              <Text className="flex-1 text-body font-semibold text-ink">
                {item.name}
              </Text>
              <TypeDot type={item.type1} size={16} />
              {item.type2 && <TypeDot type={item.type2} size={16} />}
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}

function NaturePickerModal({
  visible,
  natures,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  natures: ReturnType<typeof listNatures>;
  selectedId: number;
  onSelect: (id: number) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = q
    ? natures.filter(
        (n) =>
          n.name.toLowerCase().includes(q) ||
          natureEffect(n).toLowerCase().includes(q),
      )
    : natures;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 bg-canvas"
        style={{ paddingTop: Math.max(16, insets.top) }}
      >
        <View className="flex-row items-center justify-between px-4 pb-3">
          <Text className="text-headline font-bold text-ink">
            Choose nature
          </Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text className="text-body font-semibold text-accent">Done</Text>
          </Pressable>
        </View>
        <View className="px-4 pb-3">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Nature or stat (e.g. Timid, +Spe)"
            clearable
          />
        </View>
        <FlatList
          data={filtered}
          keyExtractor={(n) => String(n.id)}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => {
                setQuery("");
                onSelect(item.id);
              }}
              className={`flex-row items-center justify-between bg-surface px-4 py-3 active:bg-sunken ${
                index === 0 ? "rounded-t-card" : "border-t border-line"
              } ${index === filtered.length - 1 ? "rounded-b-card" : ""}`}
            >
              <Text
                className={`text-body font-semibold ${
                  item.id === selectedId ? "text-accent" : "text-ink"
                }`}
              >
                {item.name}
              </Text>
              <Text className="text-callout text-ink-muted">
                {natureEffect(item)}
              </Text>
            </Pressable>
          )}
        />
      </View>
    </Modal>
  );
}
