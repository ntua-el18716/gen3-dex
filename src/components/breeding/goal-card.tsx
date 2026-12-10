import { LinearGradient } from "expo-linear-gradient";
import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Card, Divider, TABULAR, Tag } from "@/components/ui";
import type { BreedingGoalMeta } from "@/db/breeding-queries";
import type { Stat } from "@/db/schema";
import { formatEggGroups } from "@/lib/breeding";
import {
  analyzeIvProgress,
  calculateGen3IvOdds,
  toggleStatInList,
  type BreedingGoal,
} from "@/lib/breeding-goals";
import { confirmAction } from "@/lib/confirm";
import { GAME_INFO } from "@/lib/games";
import { DISPLAY_STATS, STAT_SHORT } from "@/lib/stat-labels";
import { natureEffect } from "@/lib/team-labels";
import { hexToRgb, mix, typeColor } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

const ITEM_EVERSTONE = 195;

export type NatureInfo = {
  id: number;
  name: string;
  increasedStat: Stat | null;
  decreasedStat: Stat | null;
};

type Props = {
  goal: BreedingGoal;
  meta: BreedingGoalMeta;
  nature: NatureInfo | null;
  compatibleBoxCount: number;
  onUpdate: (change: (g: BreedingGoal) => BreedingGoal) => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenPartners: () => void;
  onOpenBoxPicker: () => void;
  onSaveToBox: (perfectIvs: Stat[]) => void;
};

function formatPercent(p: number): string {
  if (p >= 0.9995) return "100%";
  if (p >= 0.1) return `${(p * 100).toFixed(1)}%`;
  if (p >= 0.005) return `${(p * 100).toFixed(2)}%`;
  if (p >= 0.0001) return `${(p * 100).toFixed(3)}%`;
  return "< 0.01%";
}

function formatExpectedEggs(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n < 10) return n.toFixed(1);
  if (n < 10_000) return Math.round(n).toLocaleString();
  if (n < 1_000_000) return `${(n / 1_000).toFixed(1)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/** Interactive breeding planner card for one Goal Pokémon. */
export function GoalCard({
  goal,
  meta,
  nature,
  compatibleBoxCount,
  onUpdate,
  onEdit,
  onDelete,
  onOpenPartners,
  onOpenBoxPicker,
  onSaveToBox,
}: Props) {
  const colors = useColors();
  const { surface } = usePalette();
  const isEmerald = goal.game === "emerald";

  const typeRgb = hexToRgb(typeColor(meta.species.type1));
  const gradientStart = mix(typeRgb, surface, 0.15);
  const gradientEnd = mix(typeRgb, surface, 0);

  const selectedEggMoves = useMemo(() => {
    const wanted = new Set(goal.eggMoveIds);
    return meta.eggMoves.filter((m) => wanted.has(m.id));
  }, [goal.eggMoveIds, meta.eggMoves]);

  const needNature = nature !== null && !goal.natureDone;
  const hasIvTargets = goal.targetIvs.length > 0;

  const odds = useMemo(
    () =>
      calculateGen3IvOdds({
        game: goal.game,
        targetIvs: goal.targetIvs,
        motherIvs: goal.motherIvs,
        fatherIvs: goal.fatherIvs,
        hasTargetNature: needNature,
        everstone: goal.everstone,
      }),
    [
      goal.game,
      goal.targetIvs,
      goal.motherIvs,
      goal.fatherIvs,
      needNature,
      goal.everstone,
    ],
  );

  const progress = useMemo(
    () =>
      analyzeIvProgress({
        game: goal.game,
        targetIvs: goal.targetIvs,
        motherIvs: goal.motherIvs,
        fatherIvs: goal.fatherIvs,
      }),
    [goal.game, goal.targetIvs, goal.motherIvs, goal.fatherIvs],
  );

  const hatchSteps = meta.eggSpecies.eggCycles * 256;
  const flameBodySteps = Math.round(hatchSteps / 2);

  const coachingTip = useMemo(() => {
    if (!hasIvTargets) return null;
    if (
      isEmerald &&
      goal.targetIvs.includes("hp") &&
      (!goal.motherIvs.includes("hp") || !goal.fatherIvs.includes("hp"))
    ) {
      return "Emerald quirk: HP only rolls on Pick 1 (16.7%) — put 31 HP on both parents first.";
    }
    if (
      needNature &&
      isEmerald &&
      !goal.everstone &&
      progress.pairCovered > 0
    ) {
      return "Give an Everstone to the Mother/Ditto to boost nature odds from 4% → 52%.";
    }
    return progress.nextStepLabel;
  }, [
    hasIvTargets,
    isEmerald,
    goal.targetIvs,
    goal.motherIvs,
    goal.fatherIvs,
    goal.everstone,
    needNature,
    progress.pairCovered,
    progress.nextStepLabel,
  ]);

  const cumulativeChance = useMemo(() => {
    if (goal.eggsHatched <= 0) return null;
    if (!hasIvTargets && !needNature) return null;
    const p = odds.combinedProbability;
    if (p <= 0 || p >= 1) return null;
    return 1 - Math.pow(1 - p, goal.eggsHatched);
  }, [goal.eggsHatched, hasIvTargets, needNature, odds.combinedProbability]);

  const confirmDelete = () => {
    confirmAction({
      title: `Remove ${meta.species.name} goal?`,
      message: "This removes the saved breeding plan and hatch count.",
      confirmLabel: "Remove",
      onConfirm: onDelete,
    });
  };

  const partnerLabel = meta.dittoOnly
    ? "Ditto only"
    : `${formatEggGroups(meta.eggGroups)} · ${meta.partners.length} partners`;

  const motherLabel = meta.dittoOnly ? "Ditto" : "Mother / Ditto";
  const fatherLabel = meta.dittoOnly ? meta.species.name : "Father";

  const saveBoxIvs = meta.dittoOnly
    ? goal.fatherIvs
    : progress.motherHits >= progress.fatherHits
      ? goal.motherIvs
      : goal.fatherIvs;
  const canSaveToBox = meta.dittoOnly
    ? progress.fatherHits >= 1
    : progress.bestParentHits >= 1;

  return (
    <Card>
      {/* Tinted species header */}
      <LinearGradient
        colors={[gradientStart, gradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
      >
        <View className="flex-row items-start gap-3 p-4 pb-3.5">
          <Link href={`/pokemon/${meta.species.id}`} asChild>
            <Pressable
              aria-label={`Open ${meta.species.name} Pokédex page`}
              className="h-16 w-16 items-center justify-center rounded-tile bg-surface/75 active:opacity-75"
            >
              <Sprite id={meta.species.id} size={58} game={goal.game} />
            </Pressable>
          </Link>

          <View className="flex-1 gap-1">
            <View className="flex-row flex-wrap items-center gap-1.5">
              <Text
                className="shrink text-title font-bold text-ink"
                numberOfLines={1}
              >
                {meta.species.name}
              </Text>
              <Tag>{GAME_INFO[goal.game].name}</Tag>
            </View>

            <Text className="text-caption text-ink-muted" numberOfLines={2}>
              {meta.eggSpecies.id !== meta.species.id
                ? `Hatches as ${meta.eggSpecies.name} · `
                : ""}
              {isEmerald
                ? `${flameBodySteps.toLocaleString()} steps (Flame Body)`
                : `${hatchSteps.toLocaleString()} steps`}
            </Text>

            <View className="flex-row flex-wrap items-center gap-1.5 pt-0.5">
              <Pressable
                onPress={onOpenPartners}
                className="flex-row items-center gap-1 rounded-full bg-surface/90 px-2.5 py-1 active:opacity-70"
              >
                <Text className="text-micro font-semibold text-accent">
                  {partnerLabel}
                </Text>
                <SymbolView
                  name={{
                    ios: "chevron.right",
                    android: "chevron_right",
                    web: "chevron_right",
                  }}
                  tintColor={colors.accent}
                  size={11}
                />
              </Pressable>

              {meta.incense && <Tag>{`Hold ${meta.incense}`}</Tag>}
            </View>
            {meta.parentNote && (
              <Text className="pt-0.5 text-micro text-ink-muted">
                {meta.parentNote}
              </Text>
            )}
          </View>

          <View className="flex-row items-center gap-1">
            <Pressable
              onPress={onEdit}
              hitSlop={6}
              aria-label={`Edit ${meta.species.name} goal`}
              className="h-8 w-8 items-center justify-center rounded-full bg-surface/75 active:opacity-70"
            >
              <SymbolView
                name={{ ios: "pencil", android: "edit", web: "edit" }}
                tintColor={colors.ink}
                size={15}
              />
            </Pressable>
            <Pressable
              onPress={confirmDelete}
              hitSlop={6}
              aria-label={`Remove ${meta.species.name} goal`}
              className="h-8 w-8 items-center justify-center rounded-full bg-surface/75 active:opacity-70"
            >
              <SymbolView
                name={{ ios: "trash", android: "delete", web: "delete" }}
                tintColor={colors["ink-muted"]}
                size={15}
              />
            </Pressable>
          </View>
        </View>
      </LinearGradient>

      {/* Step 1: Egg Moves */}
      {selectedEggMoves.length > 0 && (
        <>
          <Divider />
          <View className="gap-2.5 px-4 py-3">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-caption font-bold uppercase tracking-wide text-ink-muted">
                Egg Moves
              </Text>
              <DonePill
                done={goal.eggMovesDone}
                onToggle={() =>
                  onUpdate((g) => ({ ...g, eggMovesDone: !g.eggMovesDone }))
                }
              />
            </View>
            <View
              className={`flex-row flex-wrap gap-1.5 ${
                goal.eggMovesDone ? "opacity-55" : ""
              }`}
            >
              {selectedEggMoves.map((m) => (
                <Link
                  key={m.id}
                  href={`/breed?pokemon=${goal.pokemonId}&move=${m.id}&game=${goal.game}`}
                  asChild
                >
                  <Pressable className="flex-row items-center gap-1.5 rounded-full bg-sunken py-1 pl-1.5 pr-2.5 active:opacity-70">
                    <TypeDot type={m.type} size={18} />
                    <Text className="text-caption font-semibold text-ink">
                      {m.name}
                    </Text>
                    <SymbolView
                      name={{
                        ios: "chevron.right",
                        android: "chevron_right",
                        web: "chevron_right",
                      }}
                      tintColor={colors["ink-subtle"]}
                      size={11}
                    />
                  </Pressable>
                </Link>
              ))}
            </View>
            <Text className="text-micro text-ink-subtle">
              Tap a move for direct fathers &amp; breeding chains.
            </Text>
          </View>
        </>
      )}

      {/* Step 2: Target Nature */}
      {nature && (
        <>
          <Divider />
          <View className="gap-2.5 px-4 py-3">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1 flex-row flex-wrap items-center gap-1.5">
                <Text className="text-caption font-bold uppercase tracking-wide text-ink-muted">
                  Nature
                </Text>
                <Text className="text-callout font-bold text-ink">
                  {nature.name}
                </Text>
                <Text className="text-caption text-ink-subtle">
                  {natureEffect(nature)}
                </Text>
              </View>
              <DonePill
                done={goal.natureDone}
                onToggle={() =>
                  onUpdate((g) => ({ ...g, natureDone: !g.natureDone }))
                }
              />
            </View>

            {isEmerald && !goal.natureDone && (
              <Pressable
                onPress={() =>
                  onUpdate((g) => ({ ...g, everstone: !g.everstone }))
                }
                role="checkbox"
                aria-checked={goal.everstone}
                className={`flex-row items-center justify-between gap-2.5 rounded-tile px-3 py-2 active:opacity-75 ${
                  goal.everstone ? "bg-accent/15" : "bg-sunken/70"
                }`}
              >
                <View className="flex-1 flex-row items-center gap-2">
                  <ItemIcon id={ITEM_EVERSTONE} size={22} />
                  <View className="flex-1">
                    <Text className="text-caption font-semibold text-ink">
                      Everstone on {meta.dittoOnly ? "Ditto" : "Mother / Ditto"}
                    </Text>
                    <Text className="text-micro text-ink-subtle">
                      {goal.everstone
                        ? "Active · 52% chance per egg"
                        : "Off · 4% random chance per egg"}
                    </Text>
                  </View>
                </View>
                <View
                  className={`rounded-full px-2.5 py-1 ${
                    goal.everstone ? "bg-accent" : "bg-surface"
                  }`}
                >
                  <Text
                    className={`text-micro font-bold ${
                      goal.everstone ? "text-on-accent" : "text-ink-muted"
                    }`}
                  >
                    {goal.everstone ? "ON" : "OFF"}
                  </Text>
                </View>
              </Pressable>
            )}

            {!hasIvTargets && !goal.natureDone && (
              <Text className="text-micro text-ink-muted" style={TABULAR}>
                Nature odds: {formatPercent(odds.natureProbability)} per egg (~1
                in {formatExpectedEggs(odds.expectedEggs)} eggs)
              </Text>
            )}
          </View>
        </>
      )}

      {/* Step 3: IV Breeding Progress Ladder + Parent 31-IV Matrix & Live Odds */}
      {hasIvTargets && (
        <>
          <Divider />
          <View className="gap-3 px-4 py-3.5">
            {/* Header + From Box button */}
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-caption font-bold uppercase tracking-wide text-ink-muted">
                IV Progress &amp; Parents
              </Text>
              <Pressable
                onPress={onOpenBoxPicker}
                className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 active:opacity-70 ${
                  compatibleBoxCount > 0 ? "bg-accent/15" : "bg-sunken"
                }`}
              >
                <SymbolView
                  name={{
                    ios: "shippingbox.fill",
                    android: "inventory_2",
                    web: "inventory_2",
                  }}
                  tintColor={
                    compatibleBoxCount > 0 ? colors.accent : colors["ink-muted"]
                  }
                  size={12}
                />
                <Text
                  className={`text-micro font-semibold ${
                    compatibleBoxCount > 0 ? "text-accent" : "text-ink-muted"
                  }`}
                  style={TABULAR}
                >
                  {compatibleBoxCount > 0
                    ? `From Box (${compatibleBoxCount})`
                    : "From Box"}
                </Text>
              </Pressable>
            </View>

            {/* Visual IV Ladder (0 → 1×31 → 2×31 → 3×31) */}
            <View className="gap-1.5 rounded-tile bg-sunken/60 px-3 py-2.5">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 text-caption font-bold text-ink">
                  {progress.stageLabel}
                </Text>
                <Text
                  className="text-micro font-semibold text-ink-muted"
                  style={TABULAR}
                >
                  Pair {progress.pairCovered}/{progress.targetCount}
                </Text>
              </View>

              {/* Segmented milestone bar */}
              <View className="flex-row items-center gap-1.5 pt-0.5">
                {Array.from({ length: progress.targetCount }, (_, idx) => {
                  const stepNum = idx + 1;
                  const parentReached = stepNum <= progress.bestParentHits;
                  const pairCovers = stepNum <= progress.pairCovered;
                  return (
                    <View key={stepNum} className="flex-1 gap-1">
                      <View
                        className={`h-2 rounded-full ${
                          parentReached
                            ? "bg-accent"
                            : pairCovers
                              ? "bg-accent/35"
                              : "bg-line"
                        }`}
                      />
                      <Text
                        className={`text-center text-[10px] font-semibold ${
                          parentReached
                            ? "text-accent"
                            : pairCovers
                              ? "text-ink-muted"
                              : "text-ink-subtle"
                        }`}
                        style={TABULAR}
                      >
                        {stepNum}×31
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* 6-stat toggle matrix */}
            <View className="gap-1.5">
              {/* Column headers */}
              <View className="flex-row items-center gap-1">
                <View className="w-[88px]" />
                {DISPLAY_STATS.map((stat) => {
                  const isTarget = goal.targetIvs.includes(stat);
                  return (
                    <View
                      key={stat}
                      className="flex-1 items-center justify-center"
                    >
                      <Text
                        className={`text-micro ${
                          isTarget
                            ? "font-bold text-accent"
                            : "font-medium text-ink-subtle"
                        }`}
                      >
                        {STAT_SHORT[stat]}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <ParentIvRow
                label={motherLabel}
                targetIvs={goal.targetIvs}
                parentIvs={goal.motherIvs}
                onToggle={(stat) =>
                  onUpdate((g) => ({
                    ...g,
                    motherIvs: toggleStatInList(g.motherIvs, stat),
                  }))
                }
              />

              <ParentIvRow
                label={fatherLabel}
                targetIvs={goal.targetIvs}
                parentIvs={goal.fatherIvs}
                onToggle={(stat) =>
                  onUpdate((g) => ({
                    ...g,
                    fatherIvs: toggleStatInList(g.fatherIvs, stat),
                  }))
                }
              />
            </View>

            {/* Next Intermediate Milestone card (e.g. 1×31 + 1×31 → 2×31 on the way to 3×31) */}
            {progress.nextMilestone && (
              <View className="gap-2 rounded-tile border border-accent/25 bg-accent/10 px-3 py-2.5">
                <View className="flex-row items-baseline justify-between gap-2">
                  <Text className="flex-1 text-caption font-bold text-accent">
                    Next step: {progress.nextMilestone.count}×31 (
                    {DISPLAY_STATS.filter((s) =>
                      progress.nextMilestone!.stats.includes(s),
                    )
                      .map((s) => STAT_SHORT[s])
                      .join(" + ")}
                    )
                  </Text>
                  <Text
                    className="text-caption font-bold text-ink"
                    style={TABULAR}
                  >
                    ~1 in{" "}
                    {formatExpectedEggs(
                      progress.nextMilestone.odds.expectedEggs,
                    )}{" "}
                    eggs
                  </Text>
                </View>

                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text className="text-micro text-ink-muted">
                    Hatched this {progress.nextMilestone.count}×31? Promote it:
                  </Text>
                  <View className="flex-row items-center gap-1.5">
                    {!meta.dittoOnly && (
                      <Pressable
                        onPress={() =>
                          onUpdate((g) => ({
                            ...g,
                            motherIvs: [...progress.nextMilestone!.stats],
                          }))
                        }
                        className="rounded-full bg-surface px-2.5 py-1 active:opacity-70"
                      >
                        <Text className="text-micro font-bold text-accent">
                          → Mother
                        </Text>
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() =>
                        onUpdate((g) => ({
                          ...g,
                          fatherIvs: [...progress.nextMilestone!.stats],
                        }))
                      }
                      className="rounded-full bg-surface px-2.5 py-1 active:opacity-70"
                    >
                      <Text className="text-micro font-bold text-accent">
                        → {meta.dittoOnly ? meta.species.name : "Father"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            )}

            {/* Live Final Goal Odds readout */}
            <View className="gap-1.5 rounded-tile bg-sunken/70 px-3 py-2.5">
              <View className="flex-row items-baseline justify-between gap-2">
                <Text
                  className="text-headline font-bold text-ink"
                  style={TABULAR}
                >
                  ~1 in {formatExpectedEggs(odds.expectedEggs)} eggs
                </Text>
                <Text
                  className="text-callout font-bold text-accent"
                  style={TABULAR}
                >
                  {formatPercent(odds.combinedProbability)} / egg
                </Text>
              </View>

              <Text className="text-micro text-ink-muted">
                Final {goal.targetIvs.length}×31
                {needNature && nature
                  ? ` + ${nature.name} (${
                      isEmerald && goal.everstone ? "Everstone 52%" : "4%"
                    })`
                  : ""}
                {" · "}
                {isEmerald
                  ? "Emerald IV inheritance"
                  : "R/S/FR/LG IV inheritance"}
              </Text>

              {coachingTip && (
                <View className="flex-row items-start gap-1.5 pt-0.5">
                  <SymbolView
                    name={{
                      ios: "lightbulb.fill",
                      android: "lightbulb",
                      web: "lightbulb",
                    }}
                    tintColor={colors.accent}
                    size={13}
                  />
                  <Text className="flex-1 text-micro text-ink">
                    {coachingTip}
                  </Text>
                </View>
              )}
            </View>

            {/* Quick save hatched breeder to Box */}
            {canSaveToBox && (
              <Pressable
                onPress={() => onSaveToBox(saveBoxIvs)}
                className="flex-row items-center justify-center gap-1.5 rounded-tile bg-sunken/60 py-2 active:opacity-70"
              >
                <SymbolView
                  name={{
                    ios: "tray.and.arrow.down",
                    android: "save_alt",
                    web: "save_alt",
                  }}
                  tintColor={colors["ink-muted"]}
                  size={14}
                />
                <Text className="text-micro font-semibold text-ink-muted">
                  Save {meta.eggSpecies.name} ({saveBoxIvs.length}×31) to
                  Breeders Box
                </Text>
              </Pressable>
            )}
          </View>
        </>
      )}

      {/* Footer: Egg Hatch Counter */}
      <Divider />
      <View className="flex-row items-center justify-between gap-3 bg-sunken/40 px-4 py-2.5">
        <View className="flex-1 gap-0.5">
          <Text className="text-caption font-semibold text-ink">
            Eggs hatched
          </Text>
          {cumulativeChance !== null ? (
            <Text className="text-micro text-ink-subtle" style={TABULAR}>
              {formatPercent(cumulativeChance)} chance to have hit by now
            </Text>
          ) : (
            <Text className="text-micro text-ink-subtle">
              Tap + as you hatch eggs
            </Text>
          )}
        </View>

        <View className="flex-row items-center gap-1 rounded-tile bg-sunken p-[3px]">
          <Pressable
            onPress={() =>
              onUpdate((g) => ({
                ...g,
                eggsHatched: Math.max(0, g.eggsHatched - 1),
              }))
            }
            disabled={goal.eggsHatched <= 0}
            aria-label="Decrease eggs hatched"
            className={`h-8 w-9 items-center justify-center rounded-[7px] bg-surface active:opacity-60 ${
              goal.eggsHatched <= 0 ? "opacity-40" : ""
            }`}
          >
            <Text className="text-body font-bold text-ink">−</Text>
          </Pressable>
          <Text
            className="min-w-[38px] text-center text-body font-bold text-ink"
            style={TABULAR}
          >
            {goal.eggsHatched}
          </Text>
          <Pressable
            onPress={() =>
              onUpdate((g) => ({ ...g, eggsHatched: g.eggsHatched + 1 }))
            }
            aria-label="Increase eggs hatched"
            className="h-8 w-9 items-center justify-center rounded-[7px] bg-surface active:opacity-60"
          >
            <Text className="text-body font-bold text-ink">+</Text>
          </Pressable>
        </View>
      </View>
    </Card>
  );
}

function DonePill({ done, onToggle }: { done: boolean; onToggle: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onToggle}
      role="checkbox"
      aria-checked={done}
      hitSlop={6}
      className={`flex-row items-center gap-1 rounded-full px-2.5 py-1 active:opacity-70 ${
        done ? "bg-emerald-500/15" : "bg-sunken"
      }`}
    >
      <SymbolView
        name={{
          ios: done ? "checkmark.circle.fill" : "circle",
          android: done ? "check_circle" : "radio_button_unchecked",
          web: done ? "check_circle" : "radio_button_unchecked",
        }}
        tintColor={done ? "#10B981" : colors["ink-subtle"]}
        size={14}
      />
      <Text
        className={`text-micro font-semibold ${
          done ? "text-emerald-700 dark:text-emerald-400" : "text-ink-muted"
        }`}
      >
        {done ? "Done" : "Mark done"}
      </Text>
    </Pressable>
  );
}

function ParentIvRow({
  label,
  targetIvs,
  parentIvs,
  onToggle,
}: {
  label: string;
  targetIvs: readonly Stat[];
  parentIvs: readonly Stat[];
  onToggle: (stat: Stat) => void;
}) {
  return (
    <View className="flex-row items-center gap-1">
      <Text
        className="w-[88px] pr-1 text-micro font-semibold text-ink-muted"
        numberOfLines={1}
      >
        {label}
      </Text>
      {DISPLAY_STATS.map((stat) => {
        const isTarget = targetIvs.includes(stat);
        const has31 = parentIvs.includes(stat);
        return (
          <Pressable
            key={stat}
            onPress={() => onToggle(stat)}
            role="checkbox"
            aria-checked={has31}
            aria-label={`${label} 31 ${STAT_SHORT[stat]} IV`}
            className={`h-9 flex-1 items-center justify-center rounded-[8px] active:opacity-70 ${
              has31
                ? isTarget
                  ? "bg-accent"
                  : "bg-ink/20"
                : isTarget
                  ? "border border-accent/35 bg-accent/5"
                  : "bg-sunken/70"
            }`}
          >
            <Text
              className={`text-caption font-bold ${
                has31
                  ? isTarget
                    ? "text-on-accent"
                    : "text-ink"
                  : isTarget
                    ? "text-accent/60"
                    : "text-ink-subtle"
              }`}
              style={TABULAR}
            >
              {has31 ? "31" : "·"}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
