import { LinearGradient } from "expo-linear-gradient";
import { Link, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, type ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { MoveChip } from "@/components/move-chip";
import { useTypeGradient } from "@/components/pokemon-row";
import { ItemLink } from "@/components/reference/item-link";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  Label,
  SectionTitle,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import { getShadowPokemon, type ShadowDetail } from "@/db/shadow-queries";
import { battleChanges, catchRateNote } from "@/lib/shadow";

/** One Shadow Pokémon: who has it, how hard it is to catch and purify, its moves. */
export default function ShadowPokemonDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDb();
  const shadow = useMemo(() => getShadowPokemon(db, Number(id)), [db, id]);
  if (!shadow) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Shadow Pokémon" }} />
        <Text className="text-body text-ink-muted">
          No such Shadow Pokémon.
        </Text>
      </View>
    );
  }
  return <Detail shadow={shadow} />;
}

function Detail({ shadow }: { shadow: ShadowDetail }) {
  const gradient = useTypeGradient({
    id: shadow.pokemonId,
    type1: shadow.type1,
    type2: shadow.type2,
  });
  const first = shadow.battles[0]!;
  const changes = battleChanges(shadow.battles);
  const [firstPlace, ...laterPlaces] = shadow.places;

  return (
    <ScrollView contentContainerClassName="gap-6 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: `Shadow ${shadow.name}` }} />

      <View className="overflow-hidden rounded-card">
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={{ position: "absolute", inset: 0 }}
        />
        <View className="flex-row items-center gap-4 p-4">
          <Sprite id={shadow.pokemonId} size={112} game="emerald" />
          <View className="flex-1 gap-2">
            <Text className="text-title font-bold text-ink">{shadow.name}</Text>
            <Text
              className="text-callout font-semibold text-ink-muted"
              style={TABULAR}
            >
              Lv {shadow.level}
            </Text>
            <View className="flex-row flex-wrap gap-1.5">
              <TypeBadge type={shadow.type1} />
              {shadow.type2 && <TypeBadge type={shadow.type2} />}
            </View>
          </View>
        </View>
      </View>

      <View className="flex-row gap-3">
        <Fact
          label="Heart Gauge"
          value={shadow.heartGauge.toLocaleString("en-US")}
          note="To purify it, empty the gauge"
        />
        <Fact
          label="Catch rate"
          value={String(shadow.catchRate)}
          note={catchRateNote(shadow.catchRate, shadow.usualCatchRate)}
        />
      </View>

      <View className="gap-2">
        <SectionTitle>Where to snag it</SectionTitle>
        <Card>
          <Row label="Trainer">
            {first.trainerClass} {first.trainerName}
          </Row>
          <Divider className="mx-4" />
          <Row label="First battle">{firstPlace}</Row>
          {laterPlaces.length > 0 && (
            <>
              <Divider className="mx-4" />
              <Row label="If you miss it">{laterPlaces.join(", ")}</Row>
            </>
          )}
          <Divider className="mx-4" />
          <Row label="Holds">
            {first.item ? (
              <ItemLink id={first.itemId} name={first.item} />
            ) : (
              "Nothing"
            )}
          </Row>
        </Card>
      </View>

      <View className="gap-2">
        <SectionTitle>Moves</SectionTitle>
        <Card className="gap-3 p-4">
          <Text className="text-callout text-ink-muted">
            Until it’s purified, Shadow Rush takes the place of{" "}
            {first.moves[0]!.name}.
          </Text>
          <View className="flex-row flex-wrap justify-between gap-y-2">
            {first.moves.map((m) => (
              <MoveChip key={m.id} {...m} wide />
            ))}
          </View>
          {changes.map((line) => (
            <Text key={line} className="text-callout text-ink">
              {line}.
            </Text>
          ))}
        </Card>
      </View>

      <Link
        href={{ pathname: "/pokemon/[id]", params: { id: shadow.pokemonId } }}
        asChild
      >
        <Pressable className="active:opacity-80">
          <Card className="flex-row items-center justify-between gap-3 p-4">
            <Text className="text-body font-semibold text-ink">
              {shadow.name} in the Pokédex
            </Text>
            <Chevron />
          </Card>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

function Fact({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <View style={{ flex: 1, flexBasis: 0 }}>
      <Card className="flex-1 gap-0.5 p-4">
        <Label>{label}</Label>
        <Text className="text-title font-bold text-ink" style={TABULAR}>
          {value}
        </Text>
        <Text className="text-caption text-ink-subtle">{note}</Text>
      </Card>
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View className="flex-row items-baseline gap-4 px-4 py-3">
      <Label className="w-24">{label}</Label>
      <Text className="flex-1 text-body text-ink">{children}</Text>
    </View>
  );
}
