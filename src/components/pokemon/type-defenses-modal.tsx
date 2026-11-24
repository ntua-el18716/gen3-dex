import { SymbolView } from "expo-symbols";
import { useMemo } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";

import { TypeBadge } from "@/components/type-badge";
import { Divider, Label, TABULAR } from "@/components/ui";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import type { PokemonDetail } from "@/db/queries";
import type { PokemonType } from "@/db/schema";
import { defensiveProfile } from "@/lib/type-matchups";
import { useColors } from "@/theme/theme";

type Props = {
  pokemon: PokemonDetail;
  visible: boolean;
  onClose: () => void;
};

/** Modal showing a Pokémon's Gen 3 weaknesses, resistances, immunities, and defensive abilities. */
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
    tone: string;
    types: PokemonType[];
  }[] = profile
    ? [
        {
          label: "Weak to",
          badge: "4×",
          tone: "bg-red-500/15 text-red-500",
          types: profile.quadWeak,
        },
        {
          label: "Weak to",
          badge: "2×",
          tone: "bg-orange-500/15 text-orange-500",
          types: profile.weak,
        },
        {
          label: "Resists",
          badge: "½×",
          tone: "bg-emerald-500/15 text-emerald-600",
          types: profile.resist,
        },
        {
          label: "Resists",
          badge: "¼×",
          tone: "bg-emerald-500/15 text-emerald-600",
          types: profile.quadResist,
        },
        {
          label: "Immune to",
          badge: "0×",
          tone: "bg-sunken text-ink-muted",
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
      <Pressable
        onPress={onClose}
        className="flex-1 items-center justify-center bg-black/50 px-5"
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          className="max-h-[80%] w-full max-w-[400px] overflow-hidden rounded-card bg-surface"
        >
          {/* Header */}
          <View className="flex-row items-center justify-between gap-3 px-4 pb-3 pt-4">
            <View className="flex-1 gap-1.5">
              <Text className="text-title font-bold text-ink" numberOfLines={1}>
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
                  <View className={`rounded-full px-2 py-0.5 ${b.tone}`}>
                    <Text
                      className={`text-caption font-bold ${b.tone.split(" ")[1]}`}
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
              Gen 3 type chart · all other types deal 1× neutral damage.
            </Text>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
