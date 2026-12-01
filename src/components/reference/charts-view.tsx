import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { CategoryIcon } from "@/components/category-icon";
import { TypeBadge } from "@/components/type-badge";
import { Card, Divider, SectionTitle, TABULAR } from "@/components/ui";
import { useDb } from "@/db";
import type { Stat } from "@/db/schema";
import { listNatures } from "@/db/team-queries";
import { GEN3_PHYSICAL_TYPES, GEN3_SPECIAL_TYPES } from "@/lib/damage-class";
import { STAT_NAME, STAT_SHORT, TONE_TEXT } from "@/lib/stat-labels";

import { TypeChartSection } from "./type-chart-card";

type NatureFilter = "all" | Exclude<Stat, "hp"> | "neutral";

const NATURE_FILTERS: { value: NatureFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "attack", label: "+Atk" },
  { value: "defense", label: "+Def" },
  { value: "spAttack", label: "+SpA" },
  { value: "spDefense", label: "+SpD" },
  { value: "speed", label: "+Spe" },
  { value: "neutral", label: "Neutral" },
];

/** Gen 3 quick-reference charts: Physical/Special type split and all 25 Natures. */
export function ChartsView() {
  const db = useDb();
  const natures = useMemo(() => listNatures(db), [db]);
  const [filter, setFilter] = useState<NatureFilter>("all");

  const shownNatures = useMemo(() => {
    return natures.filter((n) => {
      const isNeutral = !n.increasedStat || n.increasedStat === n.decreasedStat;
      if (filter === "all") return true;
      if (filter === "neutral") return isNeutral;
      return !isNeutral && n.increasedStat === filter;
    });
  }, [natures, filter]);

  return (
    <View className="gap-6 pb-8">
      {/* Interactive Gen 3 Type Chart */}
      <TypeChartSection />

      {/* Gen 3 Physical / Special Split */}
      <View className="gap-2">
        <SectionTitle>Physical / Special Split</SectionTitle>
        <Card className="gap-3.5 p-4">
          <Text className="text-caption text-ink-subtle">
            In Gen 3, category is determined strictly by type — not individual
            moves (e.g. Shadow Ball is Physical; Crunch and the elemental
            punches are Special).
          </Text>

          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <CategoryIcon cls="physical" size={18} />
              <Text className="text-callout font-bold text-ink">Physical</Text>
              <Text className="text-caption text-ink-subtle" style={TABULAR}>
                ({GEN3_PHYSICAL_TYPES.length} types · Attack / Defense)
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-1.5">
              {GEN3_PHYSICAL_TYPES.map((t) => (
                <TypeBadge key={t} type={t} small />
              ))}
            </View>
          </View>

          <Divider />

          <View className="gap-2">
            <View className="flex-row items-center gap-2">
              <CategoryIcon cls="special" size={18} />
              <Text className="text-callout font-bold text-ink">Special</Text>
              <Text className="text-caption text-ink-subtle" style={TABULAR}>
                ({GEN3_SPECIAL_TYPES.length} types · Sp. Atk / Sp. Def)
              </Text>
            </View>
            <View className="flex-row flex-wrap gap-1.5">
              {GEN3_SPECIAL_TYPES.map((t) => (
                <TypeBadge key={t} type={t} small />
              ))}
            </View>
          </View>
        </Card>
      </View>

      {/* 25 Natures Table */}
      <View className="gap-2.5">
        <SectionTitle
          action={
            <Text className="text-caption text-ink-subtle" style={TABULAR}>
              +10% / −10%
            </Text>
          }
        >
          {`Natures (${shownNatures.length})`}
        </SectionTitle>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {NATURE_FILTERS.map((opt) => {
            const active = opt.value === filter;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setFilter(opt.value)}
                role="tab"
                aria-selected={active}
                className={`rounded-full px-3 py-1.5 active:opacity-70 ${
                  active ? "bg-accent" : "bg-surface"
                }`}
              >
                <Text
                  className={`text-caption font-semibold ${
                    active ? "text-on-accent" : "text-ink-muted"
                  }`}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Card>
          {shownNatures.map((n, index) => {
            const isNeutral =
              !n.increasedStat || n.increasedStat === n.decreasedStat;
            return (
              <View key={n.id}>
                {index > 0 && <Divider className="ml-4" />}
                <View className="flex-row items-center justify-between gap-3 px-4 py-2.5">
                  <Text className="w-24 text-body font-semibold text-ink">
                    {n.name}
                  </Text>
                  {isNeutral ? (
                    <View className="rounded-full bg-sunken px-2.5 py-0.5">
                      <Text className="text-caption font-medium text-ink-subtle">
                        Neutral
                      </Text>
                    </View>
                  ) : (
                    <View className="flex-1 flex-row items-center justify-end gap-3">
                      <Text
                        className={`text-callout font-semibold ${TONE_TEXT.raised}`}
                      >
                        +{STAT_NAME[n.increasedStat!]}
                      </Text>
                      <Text
                        className={`min-w-[68px] text-right text-callout font-semibold ${TONE_TEXT.lowered}`}
                      >
                        −{STAT_SHORT[n.decreasedStat!]}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      </View>
    </View>
  );
}
