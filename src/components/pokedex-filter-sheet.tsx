import { SymbolView } from "expo-symbols";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";

import { EGG_GROUPS, type EggGroup } from "@/db/schema";
import {
  activeFilterCount,
  DEFAULT_POKEDEX_FILTER,
  FILTERABLE_TYPES,
  SORT_OPTIONS,
  toggleFilterType,
  type GenerationFilter,
  type PokedexFilter,
  type PokedexSortKey,
} from "@/lib/pokedex-filter";
import { titleCase } from "@/lib/pokemon-format";
import { LIGHT_TYPES, typeColor } from "@/theme/colors";
import { useColors } from "@/theme/theme";

import { ModalCardMotion } from "./motion";
import { TypeDot, TypeIcon } from "./type-badge";
import { Divider, Label, Segmented } from "./ui";

const GEN_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "1", label: "Gen I" },
  { value: "2", label: "Gen II" },
  { value: "3", label: "Gen III" },
];

const STAGE_OPTIONS: { value: "all" | "final"; label: string }[] = [
  { value: "all", label: "All stages" },
  { value: "final", label: "Fully evolved" },
];

/** Modal sheet for filtering and sorting the main Pokédex list. */
export function PokedexFilterSheet({
  visible,
  onClose,
  filter,
  onChange,
  matchCount,
}: {
  visible: boolean;
  onClose: () => void;
  filter: PokedexFilter;
  onChange: (next: PokedexFilter) => void;
  matchCount: number;
}) {
  const colors = useColors();
  const count = activeFilterCount(filter);

  const pickSort = (key: PokedexSortKey) => {
    if (filter.sort === key) {
      onChange({
        ...filter,
        sortDir: filter.sortDir === "asc" ? "desc" : "asc",
      });
    } else {
      const opt = SORT_OPTIONS.find((o) => o.key === key)!;
      onChange({ ...filter, sort: key, sortDir: opt.defaultDir });
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 items-center justify-center px-4 py-8"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      >
        <Pressable
          onPress={onClose}
          className="absolute inset-0"
          aria-label="Close filter sheet"
        />
        <ModalCardMotion
          style={{ width: "100%", maxWidth: 420, maxHeight: "85%" }}
        >
          <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
            {/* Header */}
            <View className="flex-row items-center justify-between px-4 py-3.5">
              <View className="flex-row items-baseline gap-2">
                <Text className="text-headline font-bold text-ink">
                  Filter &amp; Sort
                </Text>
                <Text className="text-caption text-ink-subtle">
                  {matchCount} shown
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                {count > 0 && (
                  <Pressable
                    onPress={() => onChange(DEFAULT_POKEDEX_FILTER)}
                    hitSlop={6}
                    className="rounded-full bg-sunken px-3 py-1.5 active:opacity-60"
                  >
                    <Text className="text-caption font-semibold text-ink-muted">
                      Reset
                    </Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={onClose}
                  hitSlop={6}
                  className="rounded-full bg-accent px-3.5 py-1.5 active:opacity-75"
                >
                  <Text className="text-caption font-bold text-on-accent">
                    Done
                  </Text>
                </Pressable>
              </View>
            </View>
            <Divider />

            <ScrollView
              contentContainerClassName="gap-5 p-4"
              showsVerticalScrollIndicator={false}
            >
              {/* Types */}
              <View className="gap-2">
                <View className="flex-row items-baseline justify-between">
                  <Label>Type</Label>
                  <Text className="text-caption text-ink-subtle">
                    {filter.types.length === 0
                      ? "Pick 1 or 2"
                      : filter.types.length === 1
                        ? "Pick a 2nd for dual-type"
                        : "Matching both types"}
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {FILTERABLE_TYPES.map((type) => {
                    const active = filter.types.includes(type);
                    const bg = typeColor(type);
                    const darkText = LIGHT_TYPES.has(type);
                    return (
                      <Pressable
                        key={type}
                        onPress={() =>
                          onChange({
                            ...filter,
                            types: toggleFilterType(filter.types, type),
                          })
                        }
                        role="checkbox"
                        aria-checked={active}
                        className="h-9 flex-row items-center gap-1.5 rounded-full pl-1.5 pr-3 active:opacity-70"
                        style={{
                          backgroundColor: active ? bg : colors.sunken,
                        }}
                      >
                        {active ? (
                          <View
                            className={`h-6 w-6 items-center justify-center rounded-full ${
                              darkText ? "bg-black/10" : "bg-white/25"
                            }`}
                          >
                            <TypeIcon type={type} size={14} />
                          </View>
                        ) : (
                          <TypeDot type={type} size={24} />
                        )}
                        <Text
                          className="text-caption font-semibold capitalize"
                          style={{
                            color: active
                              ? darkText
                                ? "#1F2937"
                                : "#FFFFFF"
                              : colors.ink,
                          }}
                        >
                          {type}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Sort */}
              <View className="gap-2">
                <View className="flex-row items-center justify-between">
                  <Label>Sort by</Label>
                  <Pressable
                    onPress={() =>
                      onChange({
                        ...filter,
                        sortDir: filter.sortDir === "asc" ? "desc" : "asc",
                      })
                    }
                    hitSlop={6}
                    className="flex-row items-center gap-1 rounded-full bg-sunken px-2.5 py-1 active:opacity-60"
                  >
                    <SymbolView
                      name={{
                        ios:
                          filter.sortDir === "asc" ? "arrow.up" : "arrow.down",
                        android:
                          filter.sortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward",
                        web:
                          filter.sortDir === "asc"
                            ? "arrow_upward"
                            : "arrow_downward",
                      }}
                      tintColor={colors.ink}
                      size={12}
                    />
                    <Text className="text-caption font-semibold text-ink">
                      {filter.sortDir === "asc" ? "Low → High" : "High → Low"}
                    </Text>
                  </Pressable>
                </View>
                <View className="flex-row flex-wrap gap-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const active = filter.sort === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => pickSort(opt.key)}
                        role="radio"
                        aria-checked={active}
                        className={`rounded-full px-3 py-1.5 active:opacity-70 ${
                          active ? "bg-accent" : "bg-sunken"
                        }`}
                      >
                        <Text
                          className={`text-caption font-semibold ${
                            active ? "text-on-accent" : "text-ink"
                          }`}
                        >
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Generation */}
              <View className="gap-2">
                <Label>Generation</Label>
                <Segmented
                  options={GEN_OPTIONS}
                  value={
                    filter.generation === null
                      ? "all"
                      : String(filter.generation)
                  }
                  onChange={(v) =>
                    onChange({
                      ...filter,
                      generation:
                        v === "all" ? null : (Number(v) as GenerationFilter),
                    })
                  }
                  fill
                  small
                />
              </View>

              {/* Evolution Stage */}
              <View className="gap-2">
                <Label>Evolution stage</Label>
                <Segmented
                  options={STAGE_OPTIONS}
                  value={filter.fullyEvolvedOnly ? "final" : "all"}
                  onChange={(v) =>
                    onChange({ ...filter, fullyEvolvedOnly: v === "final" })
                  }
                  fill
                  small
                />
              </View>

              {/* Egg Group */}
              <View className="gap-2">
                <Label>Egg group</Label>
                <View className="flex-row flex-wrap gap-1.5">
                  <Pressable
                    onPress={() => onChange({ ...filter, eggGroup: null })}
                    className={`rounded-full px-3 py-1.5 active:opacity-70 ${
                      filter.eggGroup === null ? "bg-accent" : "bg-sunken"
                    }`}
                  >
                    <Text
                      className={`text-caption font-semibold ${
                        filter.eggGroup === null ? "text-on-accent" : "text-ink"
                      }`}
                    >
                      Any
                    </Text>
                  </Pressable>
                  {EGG_GROUPS.map((group) => {
                    const active = filter.eggGroup === group;
                    return (
                      <Pressable
                        key={group}
                        onPress={() =>
                          onChange({
                            ...filter,
                            eggGroup: active ? null : (group as EggGroup),
                          })
                        }
                        className={`rounded-full px-3 py-1.5 active:opacity-70 ${
                          active ? "bg-accent" : "bg-sunken"
                        }`}
                      >
                        <Text
                          className={`text-caption font-semibold ${
                            active ? "text-on-accent" : "text-ink"
                          }`}
                        >
                          {titleCase(group)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </ScrollView>
          </View>
        </ModalCardMotion>
      </View>
    </Modal>
  );
}
