import { Link, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import {
  PalaceNatureGuideCard,
  PikeHintsCard,
  PyramidGuideSection,
} from "@/components/frontier/facility-guides";
import { SetCard } from "@/components/frontier/set-card";
import { ThreatList } from "@/components/frontier/threats";
import { MoveChip } from "@/components/move-chip";
import { Sprite } from "@/components/sprite";
import { TeamsShortcut } from "@/components/teams/teams-shortcut";
import {
  Card,
  Field,
  Pills,
  SearchField,
  SectionTitle,
  Segmented,
  Stepper,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import {
  getDomeSets,
  getDomeTrainers,
  getFactoryIvTable,
  getFactorySets,
  getFrontierBrain,
  getPikeTrainerSets,
  getPikeWildMons,
  getPossibleSets,
  getPyramidTrainerSets,
  getPyramidWildMons,
  getTrainersForBattle,
  type FrontierSetDetail,
  type FrontierTrainer,
} from "@/db/frontier-queries";
import type { PokemonType } from "@/db/schema";
import {
  battlePosition,
  brainBattle,
  factoryBrainIv,
  factoryOpponentIv,
  MIN_OPEN_LEVEL,
  narrowBySeen,
  type PikeTrainerRoom,
  opponentLevel,
  pikeWildLevel,
  pyramidWildLevels,
  type LevelMode,
} from "@/lib/frontier";
import { facilityInfo, type FacilityInfo } from "@/lib/frontier-facilities";
import {
  parseFrontierSession,
  serializeFrontierSession,
  type FacilityProgress,
  type FrontierSessionState,
} from "@/lib/frontier-state";
import type { SymbolTier } from "@/lib/frontier-symbols";
import { readPreference, writePreference } from "@/lib/preferences";
import { useFrontierSymbols } from "@/state/frontier-symbols";
import { useColors } from "@/theme/theme";

const FRONTIER_SESSION_KEY = "frontier-session";

const TIER_TO_COUNT: Record<SymbolTier, 0 | 1 | 2> = {
  none: 0,
  silver: 1,
  gold: 2,
};

const COUNT_TO_TIER: Record<0 | 1 | 2, SymbolTier> = {
  0: "none",
  1: "silver",
  2: "gold",
};

/** A possible set, the trainers who can field it and the IVs they use. */
type SetWithIvs = FrontierSetDetail & {
  possibleIvs: number[];
  trainerIds: number[];
};

export default function FacilityScreen() {
  const { facility } = useLocalSearchParams<{ facility: string }>();
  const info = facilityInfo(facility);
  if (!info) {
    return (
      <View className="flex-1 items-center justify-center">
        <Text className="text-body text-ink-muted">
          No facility “{facility}”.
        </Text>
      </View>
    );
  }
  return <Facility info={info} />;
}

function Facility({ info }: { info: FacilityInfo }) {
  const db = useDb();
  const { tierOf, setSymbol } = useFrontierSymbols();
  const [session, setSession] = useState<FrontierSessionState>(() =>
    parseFrontierSession(readPreference(FRONTIER_SESSION_KEY)),
  );
  const updateSession = useCallback(
    (change: (prev: FrontierSessionState) => FrontierSessionState) => {
      setSession((prev) => {
        const next = change(prev);
        writePreference(FRONTIER_SESSION_KEY, serializeFrontierSession(next));
        return next;
      });
    },
    [],
  );
  const updateFacility = useCallback(
    (patch: Partial<FacilityProgress>) => {
      updateSession((prev) => ({
        ...prev,
        facilities: {
          ...prev.facilities,
          [info.key]: { ...prev.facilities[info.key], ...patch },
        },
      }));
    },
    [info.key, updateSession],
  );

  const progress = session.facilities[info.key];
  const levelMode = session.levelMode;
  const setLevelMode = (next: LevelMode) =>
    updateSession((prev) => ({ ...prev, levelMode: next }));
  const battle = progress.battle;
  const setBattle = (next: number) => updateFacility({ battle: next });
  const streak = progress.streak;
  const setStreak = (next: number) => updateFacility({ streak: next });
  const towerWins = session.towerWins;
  const setTowerWins = (next: number) =>
    updateSession((prev) => ({ ...prev, towerWins: next }));
  const cleared = progress.cleared;
  const setCleared = (next: number) => updateFacility({ cleared: next });
  const floor = progress.floor;
  const setFloor = (next: number) => updateFacility({ floor: next });
  /** Pike and Pyramid: wild Pokémon, or which kind of trainer battle. */
  const encounter = progress.encounter;
  const setEncounter = (next: "wild" | PikeTrainerRoom) =>
    updateFacility({ encounter: next });
  const symbols = TIER_TO_COUNT[tierOf(info.key)];
  const setSymbols = (next: 0 | 1 | 2) =>
    setSymbol(info.key, COUNT_TO_TIER[next]);
  const partyLevel = session.partyLevel;
  const setPartyLevel = (next: number) =>
    updateSession((prev) => ({ ...prev, partyLevel: next }));
  const level = opponentLevel(levelMode, partyLevel);

  const brain = useMemo(() => getFrontierBrain(db, info.key), [db, info.key]);
  const ivTable = useMemo(() => getFactoryIvTable(db), [db]);

  // Is this battle against the Frontier Brain?
  const brainNow =
    brain &&
    (info.kind === "trainers" ||
      info.kind === "factory" ||
      info.kind === "dome")
      ? brainBattle(brain, info.kind === "dome" ? streak + 1 : battle, symbols)
      : null;

  // Opponents' possible sets (with IVs), or wild Pokémon, for the inputs.
  const result = useMemo(() => {
    switch (info.kind) {
      case "trainers": {
        const t = getTrainersForBattle(db, battle);
        return {
          kind: "sets" as const,
          sets: getPossibleSets(db, { battle, levelMode }),
          trainers: t.trainers,
          summary: trainerSummary(t.trainers),
        };
      }
      case "dome": {
        const t = getDomeTrainers(db, streak);
        const trainers = [
          ...new Map(
            [...t.regular, ...t.harder].map((tr) => [tr.id, tr]),
          ).values(),
        ];
        return {
          kind: "sets" as const,
          sets: getDomeSets(db, { streak, levelMode }),
          trainers,
          summary: trainerSummary(trainers),
        };
      }
      case "factory": {
        const iv = brainNow
          ? factoryBrainIv(ivTable, battle)
          : factoryOpponentIv(ivTable, towerWins, battle);
        const who = brainNow ? (brain?.name ?? "Noland") : "Any trainer";
        return {
          kind: "sets" as const,
          // Factory Pokémon don't depend on the trainer.
          trainers: undefined,
          sets: getFactorySets(db, { battle, levelMode }).sets.map((s) => ({
            ...s,
            possibleIvs: iv === null ? [] : [iv],
            trainerIds: [],
          })),
          summary:
            iv === null ? `${who} · random IVs` : `${who} · every IV ${iv}`,
        };
      }
      case "pike": {
        if (encounter === "wild")
          return {
            kind: "pike" as const,
            ...getPikeWildMons(db, { levelMode, roomsCleared: cleared }),
          };
        const t = getPikeTrainerSets(db, {
          roomsCleared: cleared,
          room: encounter,
          levelMode,
        });
        // In the double battle room, two different trainers send out one
        // Pokémon each, so one Pokémon says nothing about the other's
        // trainer: no narrowing there.
        const double = encounter === "double";
        return {
          kind: "sets" as const,
          sets: t.sets,
          trainers: double ? undefined : t.trainers,
          summary: double
            ? `Two of ${t.trainers.length} trainers, one Pokémon each · IVs ${ivList(t.trainers)}`
            : trainerSummary(t.trainers),
        };
      }
      case "pyramid": {
        if (encounter === "wild")
          return {
            kind: "pyramid" as const,
            ...getPyramidWildMons(db, {
              levelMode,
              floorsCleared: cleared,
              floor,
            }),
          };
        const t = getPyramidTrainerSets(db, {
          floorsCleared: cleared,
          floor,
          levelMode,
        });
        return {
          kind: "sets" as const,
          sets: t.sets,
          trainers: t.trainers,
          summary: trainerSummary(t.trainers),
        };
      }
    }
  }, [
    db,
    info.kind,
    battle,
    levelMode,
    streak,
    towerWins,
    cleared,
    floor,
    ivTable,
    encounter,
    brainNow,
    brain?.name,
  ]);

  return (
    <ScrollView
      contentContainerClassName="gap-6 px-4 pb-12 pt-2"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: info.name }} />

      <Card className="gap-5 p-4">
        <Text className="text-callout text-ink-muted">{info.rule}</Text>
        <Segmented
          options={[
            { value: "50", label: "Level 50" },
            { value: "open", label: "Open Level" },
          ]}
          value={levelMode}
          onChange={setLevelMode}
          fill
        />
        {info.kind === "trainers" || info.kind === "factory" ? (
          <Stepper
            label="Battle"
            value={battle}
            min={1}
            onChange={setBattle}
            note={battleNote(battle)}
          />
        ) : info.kind === "dome" ? (
          <Stepper
            label="Tournaments won in a row"
            value={streak}
            min={0}
            big={5}
            onChange={setStreak}
            note={`Tournament ${streak + 1}: 10 opponents from that streak's trainers, 5 from the next tier`}
          />
        ) : (
          <Stepper
            label={info.kind === "pike" ? "Rooms cleared" : "Floors cleared"}
            value={cleared}
            min={0}
            big={info.kind === "pike" ? 14 : 7}
            onChange={setCleared}
          />
        )}
        {info.kind === "factory" && (
          <Stepper
            label="Your Battle Tower Level 50 wins"
            value={towerWins}
            min={0}
            onChange={setTowerWins}
            note="A game bug: Factory opponents' IVs follow your Battle Tower Level 50 streak."
          />
        )}
        {info.kind === "pike" && (
          <Field label="Room">
            <Pills
              options={[
                { value: "wild", label: "Wild Pokémon" },
                { value: "single", label: "Trainer" },
                { value: "hard", label: "Hard trainer" },
                { value: "double", label: "Double battle" },
              ]}
              value={encounter}
              onChange={setEncounter}
              surface="card"
            />
          </Field>
        )}
        {info.kind === "pyramid" && (
          <Field label="Opponents">
            <Segmented
              options={[
                { value: "wild", label: "Wild Pokémon" },
                { value: "single", label: "Trainers" },
              ]}
              value={encounter === "wild" ? "wild" : "single"}
              onChange={setEncounter}
              fill
            />
          </Field>
        )}
        {info.kind === "pyramid" && (
          <Field label="Floor">
            <Segmented
              options={[1, 2, 3, 4, 5, 6, 7].map((f) => ({
                value: f,
                label: String(f),
              }))}
              value={floor}
              onChange={setFloor}
              fill
            />
          </Field>
        )}
        {brain && info.kind !== "pike" && info.kind !== "pyramid" && (
          <Field label={`Symbols won from ${brain.name}`}>
            <Segmented
              options={[
                { value: 0, label: "None" },
                { value: 1, label: "Silver" },
                { value: 2, label: "Both" },
              ]}
              value={symbols}
              onChange={(v) => setSymbols(v as 0 | 1 | 2)}
              fill
            />
          </Field>
        )}
        {levelMode === "open" && (
          <Stepper
            label="Your highest level"
            value={partyLevel}
            min={50}
            max={100}
            big={10}
            onChange={setPartyLevel}
            note={`Open Level opponents match your highest level, but are at least Lv ${MIN_OPEN_LEVEL}.`}
          />
        )}
      </Card>

      {brain && (
        <BrainCard
          // Re-opened on the right team whenever the battle becomes (or stops
          // being) a Brain battle.
          key={String(brainNow)}
          brain={brain}
          info={info}
          now={brainNow}
          unit={UNITS[info.kind]}
          level={level}
        />
      )}

      {/* The Factory lends you Pokémon, so there are no teams to save. */}
      {info.key !== "factory" && (
        <TeamsShortcut purpose={info.key} game="emerald" />
      )}

      {info.key === "pike" && <PikeHintsCard accent={info.color} />}
      {info.key === "palace" && <PalaceNatureGuideCard accent={info.color} />}
      {info.key === "pyramid" && (
        <PyramidGuideSection
          accent={info.color}
          floorsCleared={cleared}
          floor={floor}
        />
      )}

      {brainNow && info.kind !== "factory" ? null : result.kind === "sets" ? (
        <SetsExplorer
          key={`${battle}-${streak}-${levelMode}-${cleared}-${floor}-${encounter}`}
          sets={result.sets}
          trainers={result.trainers}
          summary={result.summary}
          level={level}
          info={info}
        />
      ) : result.kind === "pike" ? (
        <WildList
          title={`Wild Pokémon, tier ${result.tier + 1}`}
          mons={result.mons.map((m) => ({
            ...m,
            levels: String(pikeWildLevel(levelMode, m.levelDelta, partyLevel)),
          }))}
        />
      ) : (
        <WildList
          title={`Wild Pokémon, floor ${floor} of round ${result.round + 1}`}
          mons={result.mons.map((m) => {
            const l = pyramidWildLevels(levelMode, m.level, partyLevel);
            return { ...m, levels: `${l.min}–${l.max}` };
          })}
        />
      )}
    </ScrollView>
  );
}

/** What a facility's streak counts, for the Brain's schedule. */
const UNITS: Record<FacilityInfo["kind"], string> = {
  trainers: "battle",
  factory: "battle",
  dome: "tournament",
  pike: "room",
  pyramid: "floor",
};

function ivList(trainers: { fixedIv: number }[]) {
  return [...new Set(trainers.map((t) => t.fixedIv))]
    .sort((a, b) => a - b)
    .join(", ");
}

function trainerSummary(trainers: { fixedIv: number }[]) {
  return `${trainers.length} possible trainers · IVs ${ivList(trainers)}`;
}

function battleNote(battle: number) {
  const p = battlePosition(battle);
  return `Challenge ${p.challenge + 1}, battle ${p.battleInChallenge} of 7${
    p.lastBattle ? " · the 7th battle draws harder trainers" : ""
  }`;
}

/**
 * Every species the opponents can field, as a sprite grid; tap one to see
 * its possible sets with real stats. Marking a Pokémon as sent out narrows
 * everything to the trainers who could have it (narrowBySeen).
 */
function SetsExplorer({
  sets,
  trainers,
  summary,
  level,
  info,
}: {
  sets: SetWithIvs[];
  /** Who the sets belong to; without it (the Factory) nothing narrows. */
  trainers?: FrontierTrainer[];
  summary: string;
  level: number;
  info: FacilityInfo;
}) {
  const colors = useColors();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [picked, setPicked] = useState<number | null>(null);
  const [seen, setSeen] = useState<number[]>([]);

  const trainerIvMap = useMemo(
    () =>
      trainers ? new Map(trainers.map((t) => [t.id, t.fixedIv])) : undefined,
    [trainers],
  );

  const narrowed = useMemo(
    () =>
      trainers && trainerIvMap
        ? narrowBySeen(sets, seen, (id) => trainerIvMap.get(id))
        : { trainerIds: [], sets },
    [trainers, trainerIvMap, sets, seen],
  );
  const fitting = useMemo(
    () => trainers?.filter((t) => narrowed.trainerIds.includes(t.id)),
    [trainers, narrowed.trainerIds],
  );
  const nameOf = (id: number) =>
    sets.find((s) => s.pokemonId === id)?.species ?? "This Pokémon";

  // What's left to see: the fitting trainers' Pokémon, minus those seen (a
  // team never has the same species twice).
  const species = useMemo(() => {
    const byId = new Map<number, { id: number; name: string; count: number }>();
    for (const s of narrowed.sets) {
      if (seen.includes(s.pokemonId)) continue;
      const e = byId.get(s.pokemonId) ?? {
        id: s.pokemonId,
        name: s.species,
        count: 0,
      };
      e.count++;
      byId.set(s.pokemonId, e);
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [narrowed.sets, seen]);

  const q = deferredQuery.trim().toLowerCase();
  const shown = useMemo(
    () =>
      q ? species.filter((s) => s.name.toLowerCase().includes(q)) : species,
    [species, q],
  );
  const pickedSets = useMemo(
    () =>
      picked === null
        ? []
        : narrowed.sets.filter((s) => s.pokemonId === picked),
    [picked, narrowed.sets],
  );
  const pickedSeen = picked !== null && seen.includes(picked);

  return (
    <View className="gap-3">
      <View className="gap-0.5">
        <SectionTitle>{`Lv ${level} opponents can send out`}</SectionTitle>
        <Text className="px-1 text-callout text-ink-muted">
          {seen.length === 0
            ? `${summary} · ${species.length} species, ${sets.length} sets`
            : "Narrowed by what they’ve sent out"}
        </Text>
      </View>

      {seen.length > 0 && fitting && (
        <Card className="gap-3 p-4">
          <View className="flex-row flex-wrap gap-2">
            {seen.map((id) => (
              <View
                key={id}
                className="h-11 flex-row items-center rounded-full bg-sunken pl-1"
              >
                <Pressable
                  onPress={() => setPicked(id)}
                  className="flex-row items-center gap-1 active:opacity-60"
                >
                  <Sprite id={id} size={40} game="emerald" />
                  <Text className="text-callout font-semibold text-ink">
                    {nameOf(id)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setSeen(seen.filter((s) => s !== id))}
                  aria-label={`Remove ${nameOf(id)}`}
                  role="button"
                  className="h-11 w-10 items-center justify-center active:opacity-60"
                >
                  <SymbolView
                    name={{ ios: "xmark", android: "close", web: "close" }}
                    tintColor={colors["ink-muted"]}
                    size={16}
                  />
                </Pressable>
              </View>
            ))}
          </View>
          {fitting.length === 0 ? (
            <Text className="text-callout text-ink-muted">
              No trainer at this point has all of these. Remove one to see the
              rest again.
            </Text>
          ) : (
            <Text className="text-callout text-ink-muted">
              <Text className="font-semibold text-ink">
                {fitting.length === 1
                  ? `${fitting[0]!.trainerClass} ${fitting[0]!.name}`
                  : `${fitting.length} trainers`}
              </Text>
              {fitting.length === 1 ? " is" : " are"} the only{" "}
              {fitting.length === 1 ? "one" : "ones"} with{" "}
              {seen.length === 1 ? "it" : "all of them"}
              {fitting.length > 1 && fitting.length <= 4
                ? `: ${fitting.map((t) => `${t.trainerClass} ${t.name}`).join(", ")}`
                : ""}
              . Every IV is{" "}
              {[...new Set(fitting.map((t) => t.fixedIv))]
                .sort((a, b) => a - b)
                .join(" or ")}
              . {species.length} other species possible.
            </Text>
          )}
        </Card>
      )}

      {/* Rentals in the Factory: there's no team of yours to check. */}
      {info.key !== "factory" && (
        <ThreatList sets={narrowed.sets} level={level} facility={info.key} />
      )}

      {picked === null && (
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Which Pokémon did they send out?"
          clearable
        />
      )}
      {picked !== null && (
        <View className="gap-2">
          <View className="flex-row items-center justify-between px-1">
            <Text className="text-body font-semibold text-ink">
              {nameOf(picked)} has {pickedSets.length}{" "}
              {pickedSets.length === 1 ? "set" : "sets"}
            </Text>
            <Pressable
              onPress={() => setPicked(null)}
              hitSlop={8}
              role="button"
              className="active:opacity-60"
            >
              <Text className="text-body font-semibold text-accent">
                All species
              </Text>
            </Pressable>
          </View>
          {trainers && !pickedSeen && (
            <Pressable
              onPress={() => {
                setSeen([...seen, picked]);
                setPicked(null);
                setQuery("");
              }}
              role="button"
              className="h-12 flex-row items-center justify-center gap-2 rounded-tile bg-accent active:opacity-60"
            >
              <SymbolView
                name={{
                  ios: "eye.fill",
                  android: "visibility",
                  web: "visibility",
                }}
                tintColor={colors["on-accent"]}
                size={20}
              />
              <Text className="text-body font-semibold text-on-accent">
                They sent this out
              </Text>
            </Pressable>
          )}
          {pickedSets.map((s) => (
            <SetCard
              key={s.id}
              set={s}
              level={level}
              ivs={s.possibleIvs}
              accent={info.color}
            />
          ))}
        </View>
      )}
      {picked === null && (
        <View className="gap-1.5">
          {(() => {
            const rows: (typeof shown)[] = [];
            for (let i = 0; i < shown.length; i += 4) {
              rows.push(shown.slice(i, i + 4));
            }
            return rows.map((row, rowIdx) => (
              <View key={rowIdx} className="flex-row gap-1.5">
                {row.map((s) => (
                  <Pressable
                    key={s.id}
                    onPress={() => setPicked(s.id)}
                    className="items-center rounded-tile bg-surface pb-2 pt-1 active:opacity-60"
                    style={{ flex: 1, flexBasis: 0 }}
                  >
                    <Sprite id={s.id} size={56} game="emerald" />
                    <Text
                      className="px-1 text-micro font-semibold text-ink"
                      numberOfLines={1}
                    >
                      {s.name}
                    </Text>
                    <Text className="text-micro text-ink-subtle">
                      {s.count} {s.count === 1 ? "set" : "sets"}
                    </Text>
                  </Pressable>
                ))}
                {Array.from({ length: 4 - row.length }).map((_, padIdx) => (
                  <View
                    key={`pad-${padIdx}`}
                    style={{ flex: 1, flexBasis: 0 }}
                  />
                ))}
              </View>
            ));
          })()}
          {shown.length === 0 && q !== "" && (
            <Text className="p-6 text-center text-body text-ink-muted">
              No opponent here uses “{query}”.
            </Text>
          )}
        </View>
      )}
    </View>
  );
}

type Brain = NonNullable<ReturnType<typeof getFrontierBrain>>;

/** The Frontier Brain: when you meet them, and their two fixed teams. */
function BrainCard({
  brain,
  info,
  now,
  unit,
  level,
}: {
  brain: Brain;
  info: FacilityInfo;
  now: "silver" | "gold" | null;
  unit: string;
  level: number;
}) {
  const [symbol, setSymbol] = useState<"silver" | "gold">(now ?? "silver");
  const [open, setOpen] = useState(now !== null);
  const colors = useColors();
  const first = (at: number) => at - brain.streakOffset + 1;
  const team = symbol === "silver" ? brain.silver : brain.gold;
  return (
    <View
      className="gap-3 rounded-card p-4"
      style={{ backgroundColor: `${info.color}${now ? "2E" : "1A"}` }}
    >
      <Pressable
        onPress={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex-row items-center gap-3 active:opacity-60"
      >
        <View className="flex-1 gap-0.5">
          <Text className="text-caption font-semibold text-ink-muted">
            {now
              ? `This ${unit} is against the Frontier Brain`
              : "Frontier Brain"}
          </Text>
          <Text className="text-headline font-bold text-ink">
            {brain.trainerClass} {brain.name}
          </Text>
          <Text className="text-callout text-ink-muted">
            {info.kind === "pyramid"
              ? `Silver Symbol at Round 3 summit (${brain.silverAt} floors), Gold at Round 10 (${brain.goldAt} floors), then every ${brain.repeatEvery} floors. Singles only.`
              : `Silver Symbol at ${unit} ${first(brain.silverAt)}, Gold at ${first(brain.goldAt)}, then every ${brain.repeatEvery}. Singles only.`}
          </Text>
        </View>
        <SymbolView
          name={{
            ios: open ? "chevron.up" : "chevron.down",
            android: open ? "expand_less" : "expand_more",
            web: open ? "expand_less" : "expand_more",
          }}
          tintColor={colors["ink-subtle"]}
          size={22}
        />
      </Pressable>
      {open && team.length > 0 && (
        <>
          <Segmented
            options={[
              { value: "silver", label: "Silver team" },
              { value: "gold", label: "Gold team" },
            ]}
            value={symbol}
            onChange={setSymbol}
            fill
          />
          {team.map((m) => (
            <SetCard
              key={m.slot}
              set={m}
              level={level}
              ivs={[m.fixedIv]}
              accent={info.color}
              brain={{ brain: info.key, symbol, slot: m.slot }}
            />
          ))}
        </>
      )}
      {open && team.length === 0 && (
        <Text className="text-callout text-ink-muted">
          {brain.name} rents from the same pool as the other trainers.
        </Text>
      )}
    </View>
  );
}

/** Pike / Pyramid wild Pokémon with their chance and level. */
function WildList({
  title,
  mons,
}: {
  title: string;
  mons: {
    pokemonId: number;
    species: string;
    rate: number;
    levels: string;
    moves: string[];
    moveIds: number[];
    moveTypes: PokemonType[];
  }[];
}) {
  return (
    <View className="gap-2">
      <SectionTitle>{title}</SectionTitle>
      {mons.map((m, i) => (
        <Card key={`${m.pokemonId}-${i}`} className="flex-row gap-3 p-3">
          <Link
            href={{ pathname: "/pokemon/[id]", params: { id: m.pokemonId } }}
            asChild
          >
            <Pressable
              className="active:opacity-70"
              aria-label={`${m.species}'s page`}
            >
              <Sprite id={m.pokemonId} size={56} game="emerald" />
            </Pressable>
          </Link>
          <View className="flex-1 gap-1.5">
            <View className="flex-row items-center gap-2">
              <Link
                href={{
                  pathname: "/pokemon/[id]",
                  params: { id: m.pokemonId },
                }}
                asChild
              >
                <Pressable className="flex-1 active:opacity-60">
                  <Text
                    className="text-body font-bold text-ink"
                    numberOfLines={1}
                  >
                    {m.species}
                  </Text>
                </Pressable>
              </Link>
              <Tag>{`Lv ${m.levels}`}</Tag>
              <Text
                className="min-w-10 shrink-0 text-right text-body font-bold text-ink"
                style={TABULAR}
              >
                {m.rate}%
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-1">
              {m.moves.map((mv, j) => (
                <MoveChip
                  key={`${mv}-${j}`}
                  id={m.moveIds[j]}
                  name={mv}
                  type={m.moveTypes[j]}
                />
              ))}
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}
