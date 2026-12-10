import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import type { NatureInfo } from "@/components/breeding/goal-card";
import { Sprite } from "@/components/sprite";
import { Card, Divider, SectionTitle, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import { getBreedingSpeciesMap } from "@/db/breeding-queries";
import { EGG_GROUPS, type EggGroup, type Game, type Stat } from "@/db/schema";
import { DITTO_ID, formatEggGroups } from "@/lib/breeding";
import type { SavedBreeder } from "@/lib/breeding-goals";
import { confirmAction } from "@/lib/confirm";
import { titleCase } from "@/lib/pokemon-format";
import { DISPLAY_STATS, STAT_SHORT } from "@/lib/stat-labels";
import { useColors } from "@/theme/theme";

const BREEDABLE_EGG_GROUPS: readonly EggGroup[] = EGG_GROUPS.filter(
  (g) => g !== "undiscovered" && g !== "ditto",
);

type CoverageFilter = EggGroup | "all";

type Props = {
  breeders: SavedBreeder[];
  game: Game;
  naturesById: Map<number, NatureInfo>;
  onAdd: () => void;
  onEdit: (breeder: SavedBreeder) => void;
  onDelete: (id: string) => void;
};

/** Saved 31-IV Breeders Box with Egg Group coverage overview and filterable roster. */
export function BreedersTab({
  breeders,
  game,
  naturesById,
  onAdd,
  onEdit,
  onDelete,
}: Props) {
  const db = useDb();
  const colors = useColors();
  const speciesMap = useMemo(() => getBreedingSpeciesMap(db), [db]);
  const [filterGroup, setFilterGroup] = useState<CoverageFilter>("all");

  // Compute Egg Group coverage from saved Male breeders + Ditto.
  const coverage = useMemo(() => {
    const dittoStats = new Set<Stat>();
    let dittoCount = 0;

    const byGroup = new Map<
      EggGroup,
      { maleCount: number; totalCount: number; maleStats: Set<Stat> }
    >();
    for (const g of BREEDABLE_EGG_GROUPS) {
      byGroup.set(g, { maleCount: 0, totalCount: 0, maleStats: new Set() });
    }

    for (const b of breeders) {
      const sp = speciesMap.get(b.pokemonId);
      if (!sp) continue;

      if (b.pokemonId === DITTO_ID) {
        dittoCount += 1;
        for (const s of b.perfectIvs) dittoStats.add(s);
        continue;
      }

      const groups = [sp.eggGroup1, sp.eggGroup2].filter(
        (g): g is EggGroup =>
          g !== null && g !== "undiscovered" && g !== "ditto",
      );
      for (const g of groups) {
        const entry = byGroup.get(g);
        if (!entry) continue;
        entry.totalCount += 1;
        if (b.gender === "male") {
          entry.maleCount += 1;
          for (const s of b.perfectIvs) entry.maleStats.add(s);
        }
      }
    }

    let coveredGroups = 0;
    for (const entry of byGroup.values()) {
      if (entry.maleCount > 0) coveredGroups += 1;
    }

    return { dittoCount, dittoStats, byGroup, coveredGroups };
  }, [breeders, speciesMap]);

  const sortedAndFiltered = useMemo(() => {
    const list = breeders.filter((b) => {
      if (filterGroup === "all") return true;
      if (filterGroup === "ditto") return b.pokemonId === DITTO_ID;
      const sp = speciesMap.get(b.pokemonId);
      if (!sp) return false;
      return sp.eggGroup1 === filterGroup || sp.eggGroup2 === filterGroup;
    });
    return [...list].sort(
      (a, b) =>
        b.perfectIvs.length - a.perfectIvs.length || b.createdAt - a.createdAt,
    );
  }, [breeders, filterGroup, speciesMap]);

  if (breeders.length === 0) {
    return (
      <Card className="items-center gap-4 px-5 py-7">
        <View className="flex-row items-center gap-2">
          <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken">
            <Sprite id={129} size={40} game={game} />
          </View>
          <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken">
            <Sprite id={132} size={40} game={game} />
          </View>
          <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken">
            <Sprite id={293} size={40} game={game} />
          </View>
        </View>

        <View className="items-center gap-1.5">
          <Text className="text-title font-bold text-ink">
            31-IV Breeders Box
          </Text>
          <Text className="text-center text-callout text-ink-muted">
            Save your Pokémon with perfect 31 IVs — especially{" "}
            <Text className="font-semibold text-ink">Males</Text>, dual Egg
            Group bridges (like Magikarp or Whismur), and{" "}
            <Text className="font-semibold text-ink">Dittos</Text>. Track which
            Egg Groups you cover and load them into any Goal in 1 tap.
          </Text>
        </View>

        <Pressable
          onPress={onAdd}
          role="button"
          className="h-11 w-full flex-row items-center justify-center gap-2 rounded-tile bg-accent active:opacity-75"
        >
          <SymbolView
            name={{ ios: "plus", android: "add", web: "add" }}
            tintColor={colors["on-accent"]}
            size={16}
          />
          <Text className="text-body font-bold text-on-accent">
            Add 31-IV Breeder
          </Text>
        </Pressable>
      </Card>
    );
  }

  const toggleGroup = (g: EggGroup) => {
    setFilterGroup((prev) => (prev === g ? "all" : g));
  };

  const confirmDelete = (b: SavedBreeder, name: string) => {
    confirmAction({
      title: `Remove ${name}?`,
      message: "Remove this Pokémon from your 31-IV Breeders Box?",
      confirmLabel: "Remove",
      onConfirm: () => onDelete(b.id),
    });
  };

  return (
    <View className="gap-5 pb-6">
      {/* Egg Group Coverage Overview */}
      <View className="gap-2">
        <SectionTitle
          action={
            <Text
              className="text-caption font-semibold text-accent"
              style={TABULAR}
            >
              {coverage.coveredGroups} / {BREEDABLE_EGG_GROUPS.length} groups
              {coverage.dittoCount > 0 ? " + Ditto" : ""}
            </Text>
          }
        >
          Egg Group Coverage
        </SectionTitle>
        <Card className="gap-3 p-3.5">
          <Text className="text-caption text-ink-muted">
            Highlighted groups have at least one saved{" "}
            <Text className="font-semibold text-ink">♂ Male</Text> (or Ditto)
            with 31 IVs. Tap a group to filter your box.
          </Text>

          <View className="flex-row flex-wrap gap-1.5">
            {/* Ditto chip */}
            <CoverageChip
              label="Ditto"
              stats={coverage.dittoStats}
              covered={coverage.dittoCount > 0}
              selected={filterGroup === "ditto"}
              onPress={() => toggleGroup("ditto")}
            />

            {BREEDABLE_EGG_GROUPS.map((group) => {
              const info = coverage.byGroup.get(group)!;
              return (
                <CoverageChip
                  key={group}
                  label={titleCase(group)}
                  stats={info.maleStats}
                  covered={info.maleCount > 0}
                  selected={filterGroup === group}
                  onPress={() => toggleGroup(group)}
                />
              );
            })}
          </View>
        </Card>
      </View>

      {/* Saved Breeders Roster */}
      <View className="gap-2">
        <SectionTitle
          action={
            filterGroup !== "all" ? (
              <Pressable
                onPress={() => setFilterGroup("all")}
                className="rounded-full bg-sunken px-2.5 py-1 active:opacity-70"
              >
                <Text className="text-micro font-semibold text-accent">
                  {titleCase(filterGroup)} ×
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={onAdd}
                className="flex-row items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 active:opacity-70"
              >
                <SymbolView
                  name={{ ios: "plus", android: "add", web: "add" }}
                  tintColor={colors.accent}
                  size={12}
                />
                <Text className="text-micro font-bold text-accent">Add</Text>
              </Pressable>
            )
          }
        >
          {filterGroup === "all"
            ? `Saved Breeders (${sortedAndFiltered.length})`
            : `${titleCase(filterGroup)} (${sortedAndFiltered.length})`}
        </SectionTitle>

        {sortedAndFiltered.length === 0 ? (
          <Card className="items-center gap-2 px-5 py-6">
            <Text className="text-callout text-ink-muted">
              No saved breeders in {titleCase(filterGroup)} yet.
            </Text>
            <Pressable
              onPress={onAdd}
              className="rounded-full bg-accent px-4 py-1.5 active:opacity-75"
            >
              <Text className="text-caption font-bold text-on-accent">
                + Add Breeder
              </Text>
            </Pressable>
          </Card>
        ) : (
          <Card>
            {sortedAndFiltered.map((b, idx) => {
              const sp = speciesMap.get(b.pokemonId);
              if (!sp) return null;
              const isDitto = b.pokemonId === DITTO_ID;
              const groups = isDitto
                ? "Any Egg Group"
                : formatEggGroups(
                    [sp.eggGroup1, sp.eggGroup2].filter(
                      (g): g is EggGroup =>
                        g !== null && g !== "undiscovered" && g !== "ditto",
                    ),
                  );
              const isDualGroup =
                !isDitto &&
                b.gender === "male" &&
                sp.eggGroup2 !== null &&
                sp.eggGroup2 !== "undiscovered";
              const nature =
                b.natureId !== null
                  ? (naturesById.get(b.natureId) ?? null)
                  : null;
              const orderedIvs = DISPLAY_STATS.filter((s) =>
                b.perfectIvs.includes(s),
              );

              return (
                <View key={b.id}>
                  {idx > 0 && <Divider className="ml-16" />}
                  <View className="flex-row items-start gap-3 px-3.5 py-3">
                    <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken/70">
                      <Sprite id={sp.id} size={42} game={game} />
                    </View>

                    <View className="flex-1 gap-1.5">
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <Text className="text-body font-bold text-ink">
                          {sp.name}
                        </Text>
                        <GenderBadge gender={b.gender} isDitto={isDitto} />
                        {nature && <Tag>{nature.name}</Tag>}
                      </View>

                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <Text className="text-caption text-ink-muted">
                          {groups}
                        </Text>
                        {isDualGroup && <Tag>Bridge</Tag>}
                      </View>

                      <View className="flex-row flex-wrap gap-1">
                        {orderedIvs.map((stat) => (
                          <View
                            key={stat}
                            className="rounded-md bg-accent/15 px-2 py-0.5"
                          >
                            <Text
                              className="text-micro font-bold text-accent"
                              style={TABULAR}
                            >
                              31 {STAT_SHORT[stat]}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {b.note !== "" && (
                        <Text className="text-micro text-ink-subtle">
                          {b.note}
                        </Text>
                      )}
                    </View>

                    <View className="flex-row items-center gap-1">
                      <Pressable
                        onPress={() => onEdit(b)}
                        hitSlop={6}
                        aria-label={`Edit ${sp.name}`}
                        className="h-8 w-8 items-center justify-center rounded-full bg-sunken/80 active:opacity-70"
                      >
                        <SymbolView
                          name={{ ios: "pencil", android: "edit", web: "edit" }}
                          tintColor={colors.ink}
                          size={14}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => confirmDelete(b, sp.name)}
                        hitSlop={6}
                        aria-label={`Delete ${sp.name}`}
                        className="h-8 w-8 items-center justify-center rounded-full bg-sunken/80 active:opacity-70"
                      >
                        <SymbolView
                          name={{
                            ios: "trash",
                            android: "delete",
                            web: "delete",
                          }}
                          tintColor={colors["ink-muted"]}
                          size={14}
                        />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </View>
    </View>
  );
}

function CoverageChip({
  label,
  stats,
  covered,
  selected,
  onPress,
}: {
  label: string;
  stats: Set<Stat>;
  covered: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const orderedStats = DISPLAY_STATS.filter((s) => stats.has(s));
  const statText =
    orderedStats.length > 0
      ? orderedStats.map((s) => STAT_SHORT[s]).join("·")
      : null;

  return (
    <Pressable
      onPress={onPress}
      role="button"
      aria-pressed={selected}
      className={`rounded-tile px-2.5 py-1.5 active:opacity-75 ${
        selected
          ? "bg-accent"
          : covered
            ? "border border-accent/30 bg-accent/10"
            : "bg-sunken/65"
      }`}
    >
      <Text
        className={`text-micro font-bold ${
          selected ? "text-on-accent" : covered ? "text-ink" : "text-ink-subtle"
        }`}
      >
        {label}
      </Text>
      {statText && (
        <Text
          className={`text-[10px] font-semibold ${
            selected ? "text-on-accent/85" : "text-accent"
          }`}
          style={TABULAR}
        >
          {statText}
        </Text>
      )}
    </Pressable>
  );
}

function GenderBadge({
  gender,
  isDitto,
}: {
  gender: SavedBreeder["gender"];
  isDitto: boolean;
}) {
  if (isDitto) {
    return (
      <View className="rounded-md bg-purple-500/15 px-1.5 py-0.5">
        <Text className="text-micro font-bold text-purple-700 dark:text-purple-300">
          Ditto
        </Text>
      </View>
    );
  }
  if (gender === "male") {
    return (
      <View className="rounded-md bg-blue-500/15 px-1.5 py-0.5">
        <Text className="text-micro font-bold text-blue-700 dark:text-blue-300">
          ♂
        </Text>
      </View>
    );
  }
  if (gender === "female") {
    return (
      <View className="rounded-md bg-pink-500/15 px-1.5 py-0.5">
        <Text className="text-micro font-bold text-pink-700 dark:text-pink-300">
          ♀
        </Text>
      </View>
    );
  }
  return <Tag>Genderless</Tag>;
}
