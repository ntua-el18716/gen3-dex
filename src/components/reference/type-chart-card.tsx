import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { CategoryIcon } from "@/components/category-icon";
import { TypeBadge, TypeIcon } from "@/components/type-badge";
import { Card, Divider, SectionTitle, Segmented } from "@/components/ui";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import type { PokemonType } from "@/db/schema";
import { damageClass } from "@/lib/damage-class";
import {
  defensiveProfile,
  offensiveProfile,
  REAL_TYPES,
} from "@/lib/type-matchups";
import { LIGHT_TYPES, typeColor } from "@/theme/colors";
import { useColors } from "@/theme/theme";

type Mode = "defending" | "attacking";

type BucketTone = "weak" | "resist" | "immune";

const BUCKET_STYLES: Record<BucketTone, { pill: string; text: string }> = {
  weak: {
    pill: "bg-red-500/15",
    text: "text-red-600 dark:text-red-400",
  },
  resist: {
    pill: "bg-emerald-500/15",
    text: "text-emerald-700 dark:text-emerald-400",
  },
  immune: {
    pill: "bg-sunken",
    text: "text-ink-muted",
  },
};

/**
 * Interactive Gen 3 Type Chart: switch between Defending (1 or 2 types) and
 * Attacking (1 type), backed directly by the pret-imported `type_chart` table.
 */
export function TypeChartSection() {
  const db = useDb();
  const colors = useColors();
  const chart = useMemo(() => getTypeChart(db), [db]);

  const [mode, setMode] = useState<Mode>("defending");
  const [defending, setDefending] = useState<PokemonType[]>(["steel"]);
  const [attacking, setAttacking] = useState<PokemonType>("ghost");

  const toggleDefending = (type: PokemonType) => {
    setDefending((prev) => {
      if (prev.includes(type)) {
        // Keep at least one type selected so the breakdown is never empty.
        return prev.length > 1 ? prev.filter((t) => t !== type) : prev;
      }
      if (prev.length < 2) return [...prev, type];
      return [prev[0]!, type];
    });
  };

  const defProfile = useMemo(
    () =>
      defensiveProfile(defending[0] ?? "normal", defending[1] ?? null, chart),
    [defending, chart],
  );

  const atkProfile = useMemo(
    () => offensiveProfile(attacking, chart),
    [attacking, chart],
  );

  const atkClass = damageClass({ type: attacking, power: 1 });

  return (
    <View className="gap-2">
      <SectionTitle>Gen 3 Type Chart</SectionTitle>
      <Card className="gap-4 p-4">
        <Segmented
          options={[
            { value: "defending", label: "Defending (1–2 types)" },
            { value: "attacking", label: "Attacking" },
          ]}
          value={mode}
          onChange={setMode}
          fill
        />

        {/* Selected type header */}
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row flex-wrap items-center gap-1.5">
            {mode === "defending" ? (
              <>
                {defending.map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => toggleDefending(t)}
                    className="active:opacity-70"
                    aria-label={
                      defending.length > 1 ? `Remove ${t}` : `Selected ${t}`
                    }
                  >
                    <TypeBadge type={t} small />
                  </Pressable>
                ))}
                {defending.length === 1 && (
                  <Text className="pl-1 text-caption text-ink-subtle">
                    Tap a 2nd type to combine
                  </Text>
                )}
              </>
            ) : (
              <>
                <TypeBadge type={attacking} small />
                <View className="ml-1 flex-row items-center gap-1 rounded-full bg-sunken px-2.5 py-1">
                  <CategoryIcon cls={atkClass} size={14} />
                  <Text className="text-caption font-semibold capitalize text-ink-muted">
                    {atkClass}
                  </Text>
                </View>
              </>
            )}
          </View>
          {mode === "defending" && defending.length === 2 && (
            <Pressable
              onPress={() => setDefending([defending[0]!])}
              hitSlop={8}
              className="rounded-full bg-sunken px-2.5 py-1 active:opacity-60"
            >
              <Text className="text-caption font-semibold text-ink-muted">
                Single type
              </Text>
            </Pressable>
          )}
        </View>

        {/* Compact all-17 type selector */}
        <View className="flex-row flex-wrap justify-between gap-y-2">
          {REAL_TYPES.map((type) => {
            const selected =
              mode === "defending"
                ? defending.includes(type)
                : attacking === type;
            const bg = typeColor(type);
            const darkBorder = LIGHT_TYPES.has(type);
            return (
              <Pressable
                key={type}
                onPress={() =>
                  mode === "defending"
                    ? toggleDefending(type)
                    : setAttacking(type)
                }
                role={mode === "defending" ? "checkbox" : "radio"}
                aria-checked={selected}
                aria-label={type}
                className="w-[16%] items-center gap-0.5 active:opacity-70"
              >
                <View
                  className="h-9 w-9 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: bg,
                    opacity: selected ? 1 : 0.45,
                    borderWidth: selected ? 2.5 : 0,
                    borderColor: selected
                      ? darkBorder
                        ? "#1F2937"
                        : colors.ink
                      : "transparent",
                  }}
                >
                  <TypeIcon type={type} size={18} />
                </View>
                <Text
                  numberOfLines={1}
                  className={`text-[10px] capitalize ${
                    selected
                      ? "font-bold text-ink"
                      : "font-medium text-ink-subtle"
                  }`}
                >
                  {type}
                </Text>
              </Pressable>
            );
          })}
          {/* Filler to keep the last row (5 items of 6 cols) left-aligned */}
          <View className="w-[16%]" />
        </View>

        <Divider />

        {/* Live effectiveness breakdown */}
        <View className="gap-3">
          {mode === "defending" ? (
            <>
              <MatchupBucket
                mult="4×"
                label="Quad weak"
                types={defProfile.quadWeak}
                tone="weak"
              />
              <MatchupBucket
                mult="2×"
                label="Weak to"
                types={defProfile.weak}
                tone="weak"
              />
              <MatchupBucket
                mult="½×"
                label="Resists"
                types={defProfile.resist}
                tone="resist"
              />
              <MatchupBucket
                mult="¼×"
                label="Quad resists"
                types={defProfile.quadResist}
                tone="resist"
              />
              <MatchupBucket
                mult="0×"
                label="Immune to"
                types={defProfile.immune}
                tone="immune"
              />
            </>
          ) : (
            <>
              <MatchupBucket
                mult="2×"
                label="Super effective"
                types={atkProfile.superEffective}
                tone="resist"
              />
              <MatchupBucket
                mult="½×"
                label="Not very effective"
                types={atkProfile.notVeryEffective}
                tone="weak"
              />
              <MatchupBucket
                mult="0×"
                label="No effect"
                types={atkProfile.noEffect}
                tone="immune"
              />
            </>
          )}
        </View>

        <Text className="text-caption text-ink-subtle">
          Gen 3 chart: no Fairy type, and Steel resists Ghost &amp; Dark.
        </Text>
      </Card>
    </View>
  );
}

function MatchupBucket({
  mult,
  label,
  types,
  tone,
}: {
  mult: string;
  label: string;
  types: readonly PokemonType[];
  tone: BucketTone;
}) {
  if (types.length === 0) return null;
  const style = BUCKET_STYLES[tone];
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-2">
        <View className={`rounded-md px-1.5 py-0.5 ${style.pill}`}>
          <Text className={`text-micro font-bold ${style.text}`}>{mult}</Text>
        </View>
        <Text className="text-caption font-semibold text-ink-muted">
          {label}
        </Text>
      </View>
      <View className="flex-row flex-wrap gap-1.5">
        {types.map((t) => (
          <TypeBadge key={t} type={t} small />
        ))}
      </View>
    </View>
  );
}
