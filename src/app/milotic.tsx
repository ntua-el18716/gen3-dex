import { Link, Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useColorScheme } from "nativewind";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { Sprite } from "@/components/sprite";
import {
  Card,
  Chevron,
  Divider,
  Label,
  SectionTitle,
  Segmented,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import { getItemIdsByKeys } from "@/db/reference-queries";
import {
  BLENDER_PRESETS,
  DRY_BERRIES,
  DRY_DISLIKING_NATURES,
  DRY_LIKING_NATURES,
  MAX_POKEBLOCK_SHEEN,
  MILOTIC_BEAUTY_TARGET,
  simulateFeebasPlan,
  type BlenderPresetId,
  type DryPreference,
} from "@/lib/milotic";
import { useColors } from "@/theme/theme";

const PREF_OPTIONS: { value: DryPreference; label: string }[] = [
  { value: "likes", label: "Likes (+10%)" },
  { value: "neutral", label: "Neutral" },
  { value: "dislikes", label: "Dislikes (−10%)" },
];

const TIER_LABEL = {
  best: "Best",
  "pre-e4": "Pre-E4",
  budget: "Tight",
} as const;

const STEPS: readonly { title: string; detail: string }[] = [
  {
    title: "1. Catch Feebas on Route 119 (R/S/E only)",
    detail:
      "Only 6 hidden water tiles on Route 119 spawn Feebas (50% bite rate with any rod). FireRed/LeafGreen has no Contest stats — trade Feebas to R/S/E to evolve it.",
  },
  {
    title: "2. Get the Pokéblock Case",
    detail:
      "Speak to the receptionist inside the Lilycove City Contest Hall (Emerald) or Slateport City Contest Hall (Ruby/Sapphire).",
  },
  {
    title: "3. Save before blending",
    detail:
      "Always save in Lilycove Contest Hall before using the 4-seat Berry Blender (you + 3 NPCs). If you miss too many spins or get a low-level block, soft-reset.",
  },
  {
    title: "4. Reach 170 Beauty, then level up once",
    detail:
      "Once Feebas’s Beauty reaches 170 (roughly 2/3 of the Beauty bar), gain 1 level via battle or Rare Candy to evolve into Milotic.",
  },
  {
    title: "Dead internal battery warning",
    detail:
      "If your R/S/E cartridge has a dry clock battery, planted berries won’t grow and daily Berry Master gifts stop. Use existing overworld Kelpsy/Hondew berries (or clone in Emerald’s Battle Tower).",
  },
];

/**
 * Interactive Gen 3 Feebas → Milotic Beauty & Pokéblock planner + berry guide.
 */
export default function MiloticGuideScreen() {
  const db = useDb();
  const colors = useColors();
  const isDark = useColorScheme().colorScheme === "dark";
  const [preference, setPreference] = useState<DryPreference>("neutral");
  const [berryKey, setBerryKey] = useState<string>("ITEM_KELPSY_BERRY");
  const [presetId, setPresetId] = useState<BlenderPresetId>("lilycove-85");

  const berryIds = useMemo(
    () =>
      getItemIdsByKeys(
        db,
        DRY_BERRIES.map((b) => b.itemKey),
      ),
    [db],
  );

  const selectedBerry =
    DRY_BERRIES.find((b) => b.itemKey === berryKey) ?? DRY_BERRIES[0]!;
  const selectedPreset =
    BLENDER_PRESETS.find((p) => p.id === presetId) ?? BLENDER_PRESETS[0]!;

  const plan = useMemo(
    () => simulateFeebasPlan(selectedBerry, selectedPreset, preference),
    [selectedBerry, selectedPreset, preference],
  );

  const beautyFill = Math.min(1, plan.maxBeauty / MILOTIC_BEAUTY_TARGET);
  const sheenFill = Math.min(1, plan.sheenUsed / MAX_POKEBLOCK_SHEEN);

  return (
    <ScrollView contentContainerClassName="gap-5 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: "Feebas → Milotic" }} />

      {/* Hero header card */}
      <Card className="flex-row items-center gap-3 p-4">
        <View className="flex-row items-center gap-1">
          <Link
            href={{ pathname: "/pokemon/[id]", params: { id: 349 } }}
            asChild
          >
            <Pressable
              className="active:opacity-70"
              accessibilityLabel="Feebas"
            >
              <Sprite id={349} size={52} />
            </Pressable>
          </Link>
          <SymbolView
            name={{
              ios: "arrow.right",
              android: "arrow_forward",
              web: "arrow_forward",
            }}
            tintColor={colors["ink-subtle"]}
            size={16}
          />
          <Link
            href={{ pathname: "/pokemon/[id]", params: { id: 350 } }}
            asChild
          >
            <Pressable
              className="active:opacity-70"
              accessibilityLabel="Milotic"
            >
              <Sprite id={350} size={56} />
            </Pressable>
          </Link>
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-body font-bold text-ink">
            170 Beauty before 255 Sheen
          </Text>
          <Text className="text-caption text-ink-muted">
            Feed Dry Pokéblocks in R/S/E, then level up once. Pick your Feebas’s
            nature and berry below to check if it reaches 170 safely.
          </Text>
        </View>
      </Card>

      {/* Interactive planner */}
      <View className="gap-2">
        <SectionTitle>Pokéblock planner</SectionTitle>
        <Card className="gap-4 p-4">
          {/* Feebas nature preference */}
          <View className="gap-1.5">
            <Label>Feebas nature (Dry preference)</Label>
            <Segmented
              options={PREF_OPTIONS}
              value={preference}
              onChange={setPreference}
              fill
              small
            />
            <Text className="text-micro text-ink-subtle">
              {preference === "likes"
                ? `Likes Dry (+Sp. Atk): ${DRY_LIKING_NATURES.join(", ")}`
                : preference === "dislikes"
                  ? `Dislikes Dry (−Sp. Atk): ${DRY_DISLIKING_NATURES.join(", ")}`
                  : "All other 17 natures (Timid, Bold, Calm, neutral natures, etc.)"}
            </Text>
          </View>

          {/* Blender preset */}
          <View className="gap-1.5">
            <Label>Berry Blender setup</Label>
            <Segmented
              options={BLENDER_PRESETS.map((p) => ({
                value: p.id,
                label: p.shortLabel,
                a11yLabel: p.label,
              }))}
              value={presetId}
              onChange={setPresetId}
              fill
              small
            />
            <Text className="text-micro text-ink-subtle">
              {selectedPreset.note}
            </Text>
          </View>

          {/* Berry selector pills */}
          <View className="gap-1.5">
            <Label>Dry berry</Label>
            <View className="flex-row flex-wrap gap-1.5">
              {DRY_BERRIES.map((berry) => {
                const active = berry.itemKey === selectedBerry.itemKey;
                const itemId = berryIds.get(berry.itemKey);
                return (
                  <Pressable
                    key={berry.itemKey}
                    onPress={() => setBerryKey(berry.itemKey)}
                    className={`flex-row items-center gap-1.5 rounded-full py-1 pl-2 pr-3 active:opacity-70 ${
                      active ? "bg-accent" : "bg-sunken"
                    }`}
                  >
                    {itemId !== undefined && <ItemIcon id={itemId} size={18} />}
                    <Text
                      className={`text-caption font-semibold ${
                        active ? "text-on-accent" : "text-ink"
                      }`}
                    >
                      {berry.name.replace(" Berry", "")}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Divider />

          {/* Simulation verdict */}
          <View
            className={`gap-2.5 rounded-tile p-3.5 ${
              plan.evolves ? "bg-emerald-500/15" : "bg-amber-500/15"
            }`}
          >
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <View className="flex-1 flex-row items-center gap-2">
                <SymbolView
                  name={{
                    ios: plan.evolves
                      ? "checkmark.circle.fill"
                      : "exclamationmark.triangle.fill",
                    android: plan.evolves ? "check_circle" : "warning",
                    web: plan.evolves ? "check_circle" : "warning",
                  }}
                  tintColor={
                    plan.evolves
                      ? isDark
                        ? "#34D399"
                        : "#059669"
                      : isDark
                        ? "#FBBF24"
                        : "#D97706"
                  }
                  size={18}
                />
                <Text
                  className={`flex-1 text-body font-bold ${
                    plan.evolves
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-700 dark:text-amber-400"
                  }`}
                >
                  {plan.evolves
                    ? `Evolves in ${plan.blocksToEvolve} Pokéblocks`
                    : "Won’t reach 170 Beauty"}
                </Text>
              </View>
              <Tag>{`Lv ~${plan.blockLevel} · Feel ${plan.feelPerBlock}`}</Tag>
            </View>

            <Text className="text-caption text-ink-muted">
              {plan.evolves
                ? `Each ${selectedBerry.name} block adds ~${plan.gainPerBlock} Beauty (${plan.feelPerBlock} Sheen). Max capacity: ${plan.maxBlocks} blocks (up to ${plan.maxBeauty} Beauty).`
                : `Maxes out at ~${plan.maxBeauty} / ${MILOTIC_BEAUTY_TARGET} Beauty after ${plan.maxBlocks} blocks (${plan.gainPerBlock} Beauty each). Switch to Kelpsy, Hondew, Wiki, Cornn, or Pamtre — or wait for Emerald’s Blend Master.`}
            </Text>

            {/* Beauty & Sheen progress bars */}
            <View className="gap-2 pt-0.5">
              <View className="gap-1">
                <View className="flex-row items-center justify-between">
                  <Text className="text-micro font-semibold text-ink-muted">
                    Beauty reachable
                  </Text>
                  <Text
                    className="text-micro font-bold text-ink"
                    style={TABULAR}
                  >
                    {plan.maxBeauty} / {MILOTIC_BEAUTY_TARGET} needed
                  </Text>
                </View>
                <View className="h-1.5 overflow-hidden rounded-full bg-surface">
                  <View
                    className={`h-full rounded-full ${
                      plan.evolves ? "bg-emerald-600" : "bg-amber-500"
                    }`}
                    style={{ width: `${beautyFill * 100}%` }}
                  />
                </View>
              </View>

              <View className="gap-1">
                <View className="flex-row items-center justify-between">
                  <Text className="text-micro font-semibold text-ink-muted">
                    Sheen used{plan.evolves ? " at evolution" : " (full)"}
                  </Text>
                  <Text
                    className="text-micro font-bold text-ink"
                    style={TABULAR}
                  >
                    {plan.sheenUsed} / {MAX_POKEBLOCK_SHEEN}
                  </Text>
                </View>
                <View className="h-1.5 overflow-hidden rounded-full bg-surface">
                  <View
                    className="h-full rounded-full bg-accent"
                    style={{ width: `${sheenFill * 100}%` }}
                  />
                </View>
              </View>
            </View>
          </View>
        </Card>
      </View>

      {/* Recommended Dry Berries table */}
      <View className="gap-2">
        <SectionTitle>Hoenn Dry berries</SectionTitle>
        <Card>
          {DRY_BERRIES.map((berry, index) => {
            const itemId = berryIds.get(berry.itemKey);
            const rowPlan = simulateFeebasPlan(
              berry,
              selectedPreset,
              preference,
            );
            const content = (
              <View className="gap-1.5 px-4 py-3">
                <View className="flex-row items-center gap-2.5">
                  {itemId !== undefined && <ItemIcon id={itemId} size={26} />}
                  <View className="flex-1 gap-0.5">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-body font-semibold text-ink">
                        {berry.name}
                      </Text>
                      <Tag>{TIER_LABEL[berry.tier]}</Tag>
                    </View>
                    <Text
                      className="text-micro text-ink-subtle"
                      style={TABULAR}
                    >
                      Dry {berry.dry} · Smoothness {berry.smoothness} ·{" "}
                      {rowPlan.evolves
                        ? `${rowPlan.blocksToEvolve} blocks needed`
                        : "Too low for this setup"}
                    </Text>
                  </View>
                  {itemId !== undefined && <Chevron />}
                </View>
                <Text className="text-caption text-ink-muted">
                  {berry.whereToGet}
                </Text>
                <Text className="text-micro text-ink-subtle">{berry.tip}</Text>
              </View>
            );

            return (
              <View key={berry.itemKey}>
                {index > 0 && <Divider className="ml-4" />}
                {itemId !== undefined ? (
                  <Link
                    href={{ pathname: "/item/[id]", params: { id: itemId } }}
                    asChild
                  >
                    <Pressable className="active:bg-sunken">
                      {content}
                    </Pressable>
                  </Link>
                ) : (
                  content
                )}
              </View>
            );
          })}
        </Card>
      </View>

      {/* Step-by-step R/S/E guide */}
      <View className="gap-2">
        <SectionTitle>Evolution checklist</SectionTitle>
        <Card>
          {STEPS.map((step, i) => (
            <View key={step.title}>
              {i > 0 && <Divider className="ml-4" />}
              <View className="gap-1 px-4 py-3">
                <Text className="text-callout font-semibold text-ink">
                  {step.title}
                </Text>
                <Text className="text-caption text-ink-muted">
                  {step.detail}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      </View>
    </ScrollView>
  );
}
