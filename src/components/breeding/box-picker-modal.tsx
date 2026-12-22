import { SymbolView } from "expo-symbols";
import { useMemo } from "react";
import { FlatList, Modal, Pressable, Text, View } from "react-native";

import type { NatureInfo } from "@/components/breeding/goal-card";
import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { Divider, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import {
  getBreedingSpeciesMap,
  type BreedingGoalMeta,
} from "@/db/breeding-queries";
import type { Game, Stat } from "@/db/schema";
import { DITTO_ID } from "@/lib/breeding";
import type { SavedBreeder } from "@/lib/breeding-goals";
import { DISPLAY_STATS, STAT_SHORT } from "@/lib/stat-labels";
import { useColors } from "@/theme/theme";

export type MatchedBreeder = {
  breeder: SavedBreeder;
  canBeMother: boolean;
  canBeFather: boolean;
  matchingTargetHits: number;
};

/**
 * Finds every saved breeder in the player's Box that can legally breed with
 * `meta` in Gen 3 (Ditto, same-line females/genderless, or Egg-Group males),
 * sorted by how many of the goal's target 31 IVs they bring.
 */
export function matchCompatibleBreeders(
  breeders: readonly SavedBreeder[],
  meta: BreedingGoalMeta,
  targetIvs: readonly Stat[],
): MatchedBreeder[] {
  const lineSet = new Set(meta.lineIds);
  const partnerSet = new Set(meta.partners.map((p) => p.id));
  const targetSet = new Set(targetIvs);

  const out: MatchedBreeder[] = [];
  for (const breeder of breeders) {
    const isDitto = breeder.pokemonId === DITTO_ID;
    const inLine = lineSet.has(breeder.pokemonId);

    const canBeMother =
      isDitto || (!meta.dittoOnly && breeder.gender === "female" && inLine);
    const canBeFather =
      !isDitto &&
      ((breeder.gender === "male" &&
        ((!meta.dittoOnly && partnerSet.has(breeder.pokemonId)) ||
          (meta.dittoOnly && inLine))) ||
        (breeder.gender === "genderless" && meta.dittoOnly && inLine));

    if (!canBeMother && !canBeFather) continue;

    const matchingTargetHits = breeder.perfectIvs.filter((s) =>
      targetSet.has(s),
    ).length;

    out.push({ breeder, canBeMother, canBeFather, matchingTargetHits });
  }

  return out.sort(
    (a, b) =>
      b.matchingTargetHits - a.matchingTargetHits ||
      b.breeder.perfectIvs.length - a.breeder.perfectIvs.length ||
      b.breeder.createdAt - a.breeder.createdAt,
  );
}

type Props = {
  visible: boolean;
  meta: BreedingGoalMeta | null;
  game: Game;
  targetIvs: readonly Stat[];
  breeders: readonly SavedBreeder[];
  naturesById: Map<number, NatureInfo>;
  onClose: () => void;
  onAssign: (slot: "mother" | "father", ivs: Stat[]) => void;
  onAddNew: () => void;
};

/** Modal showing compatible saved 31-IV breeders to load into a Goal's Mother/Ditto or Father slot. */
export function BoxPickerModal({
  visible,
  meta,
  game,
  targetIvs,
  breeders,
  naturesById,
  onClose,
  onAssign,
  onAddNew,
}: Props) {
  const db = useDb();
  const colors = useColors();
  const speciesMap = useMemo(() => getBreedingSpeciesMap(db), [db]);

  const matches = useMemo(
    () => (meta ? matchCompatibleBreeders(breeders, meta, targetIvs) : []),
    [breeders, meta, targetIvs],
  );

  const targetSet = useMemo(() => new Set(targetIvs), [targetIvs]);

  if (!meta) return null;

  const motherSlotLabel = meta.dittoOnly ? "Set Ditto" : "Set Mother";
  const fatherSlotLabel = meta.dittoOnly
    ? `Set ${meta.species.name}`
    : "Set Father";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 items-center justify-center px-4 py-10"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      >
        <Pressable
          onPress={onClose}
          aria-label="Dismiss box picker"
          className="absolute inset-0"
        />
        <ModalCardMotion
          style={{ width: "100%", maxWidth: 420, maxHeight: "82%" }}
        >
          <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
            {/* Header */}
            <View className="flex-row items-center justify-between gap-3 px-4 pb-3 pt-4">
              <View className="flex-1 gap-0.5">
                <Text className="text-headline font-bold text-ink">
                  Load from Breeders Box
                </Text>
                <Text className="text-caption text-ink-muted">
                  Compatible 31-IV parents for {meta.species.name}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                aria-label="Close box picker"
                className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors.ink}
                  size={14}
                />
              </Pressable>
            </View>

            <Divider />

            <FlatList
              data={matches}
              keyExtractor={(item) => item.breeder.id}
              style={{ flexGrow: 0, flexShrink: 1 }}
              ItemSeparatorComponent={() => <Divider className="ml-16" />}
              ListEmptyComponent={
                <View className="items-center gap-3 px-6 py-8">
                  <Text className="text-center text-callout text-ink-muted">
                    No compatible breeders saved in your Box for{" "}
                    {meta.species.name} yet.
                  </Text>
                  <Pressable
                    onPress={() => {
                      onClose();
                      onAddNew();
                    }}
                    className="rounded-full bg-accent px-4 py-2 active:opacity-75"
                  >
                    <Text className="text-caption font-bold text-on-accent">
                      + Add 31-IV Breeder
                    </Text>
                  </Pressable>
                </View>
              }
              renderItem={({ item }) => {
                const {
                  breeder,
                  canBeMother,
                  canBeFather,
                  matchingTargetHits,
                } = item;
                const sp = speciesMap.get(breeder.pokemonId);
                if (!sp) return null;
                const isDitto = breeder.pokemonId === DITTO_ID;
                const nature =
                  breeder.natureId !== null
                    ? (naturesById.get(breeder.natureId) ?? null)
                    : null;
                const orderedIvs = DISPLAY_STATS.filter((s) =>
                  breeder.perfectIvs.includes(s),
                );

                return (
                  <View className="gap-2.5 px-4 py-3">
                    <View className="flex-row items-center gap-3">
                      <Sprite id={sp.id} size={40} game={game} />
                      <View className="flex-1 gap-1">
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <Text className="text-body font-bold text-ink">
                            {sp.name}
                          </Text>
                          <Text className="text-caption font-semibold text-ink-muted">
                            {isDitto
                              ? "Ditto"
                              : breeder.gender === "male"
                                ? "♂"
                                : breeder.gender === "female"
                                  ? "♀"
                                  : ""}
                          </Text>
                          {nature && <Tag>{nature.name}</Tag>}
                          {matchingTargetHits > 0 && (
                            <Tag>{`${matchingTargetHits} target hit${matchingTargetHits === 1 ? "" : "s"}`}</Tag>
                          )}
                        </View>

                        <View className="flex-row flex-wrap gap-1">
                          {orderedIvs.map((stat) => {
                            const isTarget = targetSet.has(stat);
                            return (
                              <View
                                key={stat}
                                className={`rounded-md px-1.5 py-0.5 ${
                                  isTarget ? "bg-accent/15" : "bg-sunken"
                                }`}
                              >
                                <Text
                                  className={`text-micro font-bold ${
                                    isTarget ? "text-accent" : "text-ink-muted"
                                  }`}
                                  style={TABULAR}
                                >
                                  31 {STAT_SHORT[stat]}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    </View>

                    <View className="flex-row gap-2">
                      {canBeMother && (
                        <Pressable
                          onPress={() => {
                            onAssign("mother", [...breeder.perfectIvs]);
                            onClose();
                          }}
                          className="flex-1 items-center justify-center rounded-tile bg-accent py-2 active:opacity-75"
                        >
                          <Text className="text-caption font-bold text-on-accent">
                            {isDitto ? "Use as Ditto" : motherSlotLabel}
                          </Text>
                        </Pressable>
                      )}
                      {canBeFather && (
                        <Pressable
                          onPress={() => {
                            onAssign("father", [...breeder.perfectIvs]);
                            onClose();
                          }}
                          className="flex-1 items-center justify-center rounded-tile bg-accent py-2 active:opacity-75"
                        >
                          <Text className="text-caption font-bold text-on-accent">
                            {fatherSlotLabel}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                );
              }}
            />
          </View>
        </ModalCardMotion>
      </View>
    </Modal>
  );
}
