import { Link, useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { FrontierMap } from "@/components/frontier/frontier-map";
import { SymbolMedal } from "@/components/frontier/symbol-medal";
import { ScreenHeader } from "@/components/screen-header";
import { Card, Divider, SectionTitle, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import { getFrontierBrain } from "@/db/frontier-queries";
import type { FrontierFacility } from "@/db/schema";
import { FACILITIES, facilityInfo } from "@/lib/frontier-facilities";
import { frontierSymbolSummary, type SymbolTier } from "@/lib/frontier-symbols";
import { useFrontierSymbols } from "@/state/frontier-symbols";
import { useColors } from "@/theme/theme";

const TIER_LABEL: Record<SymbolTier, string> = {
  none: "No symbol",
  silver: "Silver",
  gold: "Gold",
};

/** The Battle Frontier: interactive island map, Frontier Pass symbol tracker, and facility list. */
export default function FrontierScreen() {
  const db = useDb();
  const colors = useColors();
  const router = useRouter();
  const { symbols, cycleSymbol } = useFrontierSymbols();
  const [selected, setSelected] = useState<FrontierFacility | null>(null);

  const brains = useMemo(
    () => new Map(FACILITIES.map((f) => [f.key, getFrontierBrain(db, f.key)])),
    [db],
  );

  const summary = useMemo(() => frontierSymbolSummary(symbols), [symbols]);
  const selectedInfo = selected ? facilityInfo(selected) : undefined;
  const selectedBrain = selected ? brains.get(selected) : undefined;
  const selectedTier = selected ? symbols[selected] : "none";

  const openFacility = (facility: FrontierFacility) => {
    router.push({
      pathname: "/frontier/[facility]",
      params: { facility },
    });
  };

  return (
    <ScrollView contentContainerClassName="pb-10">
      <ScreenHeader
        title="Battle Frontier"
        subtitle="Who you can face in Emerald, and with what"
      />

      <View className="px-4 pt-2">
        <Card className="overflow-hidden">
          <FrontierMap
            selected={selected}
            symbols={symbols}
            onSelect={setSelected}
            onOpen={openFacility}
          />
          <Divider />

          {/* Selected facility quick preview */}
          {selectedInfo ? (
            <Link
              href={{
                pathname: "/frontier/[facility]",
                params: { facility: selectedInfo.key },
              }}
              asChild
            >
              <Pressable
                android_ripple={{ color: colors.sunken }}
                className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
              >
                <Pressable
                  onPress={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    cycleSymbol(selectedInfo.key);
                  }}
                  hitSlop={6}
                  aria-label={`Cycle ${selectedInfo.symbol} (${TIER_LABEL[selectedTier]})`}
                  className="h-11 w-11 items-center justify-center rounded-tile bg-sunken active:opacity-70"
                >
                  <SymbolMedal
                    facility={selectedInfo.key}
                    tier={selectedTier}
                    size={30}
                  />
                </Pressable>
                <View className="flex-1 gap-0.5">
                  <View className="flex-row flex-wrap items-center gap-1.5">
                    <Text className="text-headline font-semibold text-ink">
                      {selectedInfo.name}
                    </Text>
                    <Tag>{selectedInfo.symbol}</Tag>
                  </View>
                  <Text className="text-callout text-ink-muted">
                    {selectedInfo.rule}
                  </Text>
                  {selectedBrain && (
                    <Text className="text-caption text-ink-subtle">
                      Brain: {selectedBrain.trainerClass} {selectedBrain.name}
                    </Text>
                  )}
                </View>
                <SymbolView
                  name={{
                    ios: "chevron.right",
                    android: "chevron_right",
                    web: "chevron_right",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={20}
                />
              </Pressable>
            </Link>
          ) : (
            <View className="flex-row items-center gap-2 px-4 py-2.5">
              <SymbolView
                name={{
                  ios: "map.fill",
                  android: "map",
                  web: "map",
                }}
                tintColor={colors["ink-subtle"]}
                size={15}
              />
              <Text className="flex-1 text-caption text-ink-subtle">
                Tap a facility on the map to preview it, or tap a medal below to
                track Silver &amp; Gold.
              </Text>
            </View>
          )}
        </Card>
      </View>

      {/* Frontier Pass Symbol Tracker */}
      <View className="px-4 pt-5">
        <SectionTitle
          action={
            <Text
              className="text-caption font-semibold text-ink-subtle"
              style={TABULAR}
            >
              {summary.earned}/{summary.total} Silver · {summary.gold}/
              {summary.total} Gold
            </Text>
          }
        >
          Frontier Symbols
        </SectionTitle>
        <Card className="px-2 py-3">
          <View className="flex-row items-center justify-between">
            {FACILITIES.map((f) => {
              const tier = symbols[f.key];
              const isSelected = selected === f.key;
              return (
                <Pressable
                  key={f.key}
                  onPress={() => {
                    cycleSymbol(f.key);
                    setSelected(f.key);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${f.symbol}: ${TIER_LABEL[tier]}. Tap to cycle.`}
                  className={`flex-1 items-center gap-1 rounded-tile py-1.5 active:opacity-70 ${
                    isSelected ? "bg-sunken" : ""
                  }`}
                >
                  <SymbolMedal facility={f.key} tier={tier} size={30} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    className={`px-0.5 text-[10px] font-semibold ${
                      tier === "gold"
                        ? "text-ink"
                        : tier === "silver"
                          ? "text-ink-muted"
                          : "text-ink-subtle"
                    }`}
                  >
                    {f.shortName}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      </View>

      <View className="px-4 pt-5">
        <SectionTitle>Facilities</SectionTitle>
        <Card>
          {FACILITIES.map((f, i) => {
            const brain = brains.get(f.key);
            const tier = symbols[f.key];
            const isSelected = selected === f.key;
            return (
              <View key={f.key}>
                {i > 0 && <Divider className="ml-[76px]" />}
                <Link
                  href={{
                    pathname: "/frontier/[facility]",
                    params: { facility: f.key },
                  }}
                  asChild
                >
                  <Pressable
                    android_ripple={{ color: colors.sunken }}
                    className={`flex-row items-center gap-3.5 px-4 py-3.5 active:bg-sunken ${
                      isSelected ? "bg-sunken/60" : ""
                    }`}
                  >
                    <Pressable
                      onPress={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        cycleSymbol(f.key);
                      }}
                      hitSlop={6}
                      aria-label={`${f.symbol}: ${TIER_LABEL[tier]}. Tap to cycle.`}
                      className="h-11 w-11 items-center justify-center rounded-tile bg-sunken active:opacity-70"
                    >
                      <SymbolMedal facility={f.key} tier={tier} size={30} />
                    </Pressable>
                    <View className="flex-1 gap-0.5">
                      <View className="flex-row items-center gap-1.5">
                        <Text className="text-headline font-semibold text-ink">
                          {f.name}
                        </Text>
                        {tier !== "none" && <Tag>{TIER_LABEL[tier]}</Tag>}
                      </View>
                      <Text className="text-callout text-ink-muted">
                        {f.rule}
                      </Text>
                      <Text className="text-caption text-ink-subtle">
                        {brain
                          ? `${brain.trainerClass} ${brain.name} · ${f.symbol}`
                          : f.symbol}
                      </Text>
                    </View>
                    <SymbolView
                      name={{
                        ios: "chevron.right",
                        android: "chevron_right",
                        web: "chevron_right",
                      }}
                      tintColor={colors["ink-subtle"]}
                      size={20}
                    />
                  </Pressable>
                </Link>
              </View>
            );
          })}
        </Card>
      </View>
    </ScrollView>
  );
}
