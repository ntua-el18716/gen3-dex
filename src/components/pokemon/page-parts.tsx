import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { Card, Label, TABULAR } from "@/components/ui";
import { useColors } from "@/theme/theme";

/** A tile for one computed value. */
export function Figure({
  label,
  icon,
  value,
  note,
  children,
}: {
  label: string;
  icon?: ReactNode;
  value?: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <Card className="flex-1 p-4">
      <View className="flex-row items-center gap-1.5">
        {icon}
        <Label>{label}</Label>
      </View>
      {value !== undefined && (
        <Text
          className="mt-1 text-title font-bold tracking-tight text-ink"
          style={TABULAR}
        >
          {value}
        </Text>
      )}
      {children}
      <Text className="mt-0.5 text-caption text-ink-subtle">{note}</Text>
    </Card>
  );
}

/** One line of a facts card: a label (with an icon) and its value. */
export function InfoRow({
  icon,
  label,
  value,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-4 px-4 py-3">
      <View className="flex-row items-center gap-2">
        {icon}
        <Text className="text-body text-ink-muted">{label}</Text>
      </View>
      <Text className="flex-1 text-right text-body font-semibold text-ink">
        {value}
      </Text>
    </View>
  );
}

/**
 * A base stat's bar, growing in one after another (gen3-dex bc73abe).
 * Reanimated views take style objects, not classNames.
 */
export function AnimatedStatBar({
  base,
  index,
}: {
  base: number;
  index: number;
}) {
  // 255 is the highest base stat a Pokémon can have.
  const target = (base / 255) * 100;
  const pct = useSharedValue(0);
  useEffect(() => {
    pct.set(
      withDelay(
        index * 35,
        withTiming(target, { duration: 380, easing: Easing.out(Easing.cubic) }),
      ),
    );
  }, [index, pct, target]);
  const fill = useAnimatedStyle(() => ({ width: `${pct.get()}%` }));
  return (
    <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
      <Animated.View
        style={[
          {
            height: "100%",
            borderRadius: 999,
            backgroundColor: barColour(base),
          },
          fill,
        ]}
      />
    </View>
  );
}

/** Tailwind's red-400 … emerald-500, as the bars used before. */
function barColour(base: number): string {
  if (base < 50) return "#f87171";
  if (base < 80) return "#fb923c";
  if (base < 100) return "#facc15";
  if (base < 120) return "#84cc16";
  return "#10b981";
}

/** Opens the region map with every spot where this Pokémon is found. */
export function MapLink({
  pokemonId,
  label,
}: {
  pokemonId: number;
  label: string;
}) {
  const colors = useColors();
  return (
    <Link href={{ pathname: "/map", params: { pokemon: pokemonId } }} asChild>
      <Pressable className="mb-2 flex-row items-center gap-3 rounded-card bg-surface px-4 py-3 active:bg-sunken">
        <SymbolView
          name={{ ios: "map", android: "map", web: "map" }}
          tintColor={colors.accent}
          size={22}
        />
        <Text className="flex-1 text-body font-semibold text-ink">{label}</Text>
        <SymbolView
          name={{
            ios: "chevron.right",
            android: "chevron_right",
            web: "chevron_right",
          }}
          tintColor={colors["ink-subtle"]}
          size={18}
        />
      </Pressable>
    </Link>
  );
}
