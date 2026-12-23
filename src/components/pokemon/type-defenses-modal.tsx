import { SymbolView } from "expo-symbols";
import { useMemo } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { TypeBadge } from "@/components/type-badge";
import { Divider, Label, TABULAR } from "@/components/ui";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import type { PokemonDetail } from "@/db/queries";
import type { PokemonType } from "@/db/schema";
import { GENERATION } from "@/lib/app-info";
import { defensiveProfile } from "@/lib/type-matchups";
import { useColors } from "@/theme/theme";

type Props = {
  pokemon: PokemonDetail;
  visible: boolean;
  onClose: () => void;
};

/** Modal showing a Pokémon's weaknesses, resistances, immunities, and defensive abilities. */
export function TypeDefensesModal({ pokemon, visible, onClose }: Props) {
  const db = useDb();
  const colors = useColors();

  const profile = useMemo(
    () =>
      visible
        ? defensiveProfile(
            pokemon.type1,
            pokemon.type2,
            getTypeChart(db),
            pokemon.abilities.map((a) => a.key),
          )
        : null,
    [visible, db, pokemon.type1, pokemon.type2, pokemon.abilities],
  );

  const buckets: {
    label: string;
    badge: string;
    bg: string;
    text: string;
    types: PokemonType[];
  }[] = profile
    ? [
        {
          label: "Weak to",
          badge: "4×",
          bg: "bg-red-500/15",
          text: "text-red-600 dark:text-red-400",
          types: profile.quadWeak,
        },
        {
          label: "Weak to",
          badge: "2×",
          bg: "bg-orange-500/15",
          text: "text-orange-600 dark:text-orange-400",
          types: profile.weak,
        },
        {
          label: "Resists",
          badge: "½×",
          bg: "bg-emerald-500/15",
          text: "text-emerald-700 dark:text-emerald-400",
          types: profile.resist,
        },
        {
          label: "Resists",
          badge: "¼×",
          bg: "bg-emerald-500/15",
          text: "text-emerald-700 dark:text-emerald-400",
          types: profile.quadResist,
        },
        {
          label: "Immune to",
          badge: "0×",
          bg: "bg-sunken",
          text: "text-ink-muted",
          types: profile.immune,
        },
      ].filter((b) => b.types.length > 0)
    : [];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 items-center justify-center bg-black/50 px-5">
        <Pressable
          onPress={onClose}
          className="absolute inset-0"
          aria-label="Close type defenses"
        />
        <ModalCardMotion
          style={{ width: "100%", maxWidth: 400, maxHeight: "80%" }}
        >
          <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
            {/* Header */}
            <View className="flex-row items-center justify-between gap-3 px-4 pb-3 pt-4">
              <View className="flex-1 gap-1.5">
                <Text
                  className="text-title font-bold text-ink"
                  numberOfLines={1}
                >
                  {pokemon.name} defenses
                </Text>
                <View className="flex-row items-center gap-1.5">
                  <TypeBadge type={pokemon.type1} small />
                  {pokemon.type2 && <TypeBadge type={pokemon.type2} small />}
                </View>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                aria-label="Close type defenses"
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

            {/* Matchup buckets */}
            <ScrollView contentContainerClassName="gap-3.5 p-4">
              {buckets.map((b, i) => (
                <View key={`${b.label}-${b.badge}`} className="gap-2">
                  {i > 0 && <Divider className="mb-1" />}
                  <View className="flex-row items-center gap-2">
                    <View className={`rounded-full px-2 py-0.5 ${b.bg}`}>
                      <Text
                        className={`text-caption font-bold ${b.text}`}
                        style={TABULAR}
                      >
                        {b.badge}
                      </Text>
                    </View>
                    <Label>{b.label}</Label>
                  </View>
                  <View className="flex-row flex-wrap gap-1.5">
                    {b.types.map((t) => (
                      <TypeBadge key={t} type={t} small />
                    ))}
                  </View>
                </View>
              ))}

              {profile && profile.abilityNotes.length > 0 && (
                <>
                  <Divider />
                  <View className="gap-1">
                    {profile.abilityNotes.map((n) => (
                      <Text
                        key={n.abilityKey}
                        className="text-caption text-ink-muted"
                      >
                        {n.guaranteed
                          ? `${n.label} (included above).`
                          : `If ${n.label}.`}
                      </Text>
                    ))}
                  </View>
                </>
              )}

              <Text className="pt-1 text-micro text-ink-subtle">
                Gen {GENERATION} type chart · all other types deal 1× neutral
                damage.
              </Text>
            </ScrollView>
          </View>
        </ModalCardMotion>
      </View>
    </Modal>
  );
}
