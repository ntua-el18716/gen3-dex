import { Link, Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, SectionList, Text, View } from "react-native";

import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Chevron,
  SearchField,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import type { OrreGame } from "@/db/schema";
import { listShadowPokemon, type ShadowListItem } from "@/db/shadow-queries";
import { readPreference, writePreference } from "@/lib/preferences";
import {
  groupByFirstPlace,
  matchesShadow,
  ORRE_GAME_NAMES,
} from "@/lib/shadow";

const GAME_KEY = "orre.game";
const GAME_OPTIONS: { value: OrreGame; label: string }[] = [
  { value: "colosseum", label: "Colosseum" },
  { value: "xd", label: "XD" },
];

/** The Shadow Pokémon of Colosseum or XD, grouped by where each is first met. */
export default function ShadowPokemonScreen() {
  const db = useDb();
  const [query, setQuery] = useState("");
  const [game, setGame] = useState<OrreGame>(() =>
    readPreference(GAME_KEY) === "xd" ? "xd" : "colosseum",
  );
  const chooseGame = (next: OrreGame) => {
    setGame(next);
    writePreference(GAME_KEY, next);
  };
  const all = useMemo(() => listShadowPokemon(db, game), [db, game]);
  const sections = useMemo(
    () => groupByFirstPlace(all.filter((s) => matchesShadow(s, query))),
    [all, query],
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(s) => String(s.id)}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={16}
      ListHeaderComponent={
        <View className="gap-3 pt-2">
          <Stack.Screen options={{ title: "Shadow Pokémon" }} />
          <Segmented
            options={GAME_OPTIONS}
            value={game}
            onChange={chooseGame}
            fill
          />
          <Text className="px-1 text-callout text-ink-muted">
            The {all.length} Pokémon to snag and purify in{" "}
            {ORRE_GAME_NAMES[game]}, by the first place you meet them.
          </Text>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Pokémon, trainer or place"
            clearable
          />
        </View>
      }
      ListEmptyComponent={
        <Text className="px-1 pt-6 text-body text-ink-muted">
          No Shadow Pokémon matches “{query.trim()}”.
        </Text>
      }
      ListFooterComponent={
        <Text className="px-1 pt-6 text-caption text-ink-subtle">
          Data from the US version of {ORRE_GAME_NAMES[game]}; other versions
          may differ. Places from Bulbapedia.
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <View className="pb-2 pt-5">
          <SectionTitle>{section.title}</SectionTitle>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <ShadowRow
          shadow={item}
          first={index === 0}
          last={index === section.data.length - 1}
        />
      )}
    />
  );
}

function ShadowRow({
  shadow,
  first,
  last,
}: {
  shadow: ShadowListItem;
  first: boolean;
  last: boolean;
}) {
  return (
    <Link href={{ pathname: "/orre/[id]", params: { id: shadow.id } }} asChild>
      <Pressable
        className={`flex-row items-center gap-3 bg-surface py-1.5 pl-2 pr-4 active:bg-sunken ${
          first ? "rounded-t-card pt-2.5" : ""
        } ${last ? "rounded-b-card pb-2.5" : "border-b border-line"}`}
      >
        <Sprite id={shadow.pokemonId} size={48} game="emerald" />
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-1.5">
            <Text
              className="shrink text-body font-semibold text-ink"
              numberOfLines={1}
            >
              {shadow.name}
            </Text>
            <TypeDot type={shadow.type1} size={16} />
            {shadow.type2 && <TypeDot type={shadow.type2} size={16} />}
          </View>
          <Text className="text-caption text-ink-subtle" numberOfLines={1}>
            {shadow.battleLevel === null && "Gift from "}
            {shadow.trainerClass} {shadow.trainerName}
          </Text>
        </View>
        <Text
          className="text-callout font-semibold text-ink-muted"
          style={TABULAR}
        >
          Lv {shadow.level}
        </Text>
        <Chevron />
      </Pressable>
    </Link>
  );
}
