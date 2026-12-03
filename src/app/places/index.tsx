import { Stack } from "expo-router";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Platform, SectionList, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { PlaceRow } from "@/components/places/place-row";
import { SearchField, SectionTitle } from "@/components/ui";
import { useDb } from "@/db";
import { hasCachedPlaces, listPlaces, listPokemon } from "@/db/queries";
import { GAME_INFO } from "@/lib/games";
import { PLACE_KIND_TITLES, type PlaceKind } from "@/lib/places";
import { useCurrentGame } from "@/state/current-game";

const EMPTY_IDS: number[] = [];

/**
 * Every place with Pokémon in the current game: routes, towns, caves.
 * Search by a place's name, or by a Pokémon's to see where it lives.
 */
export default function PlacesScreen() {
  const db = useDb();
  const { game } = useCurrentGame();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [ready, setReady] = useState(() => hasCachedPlaces(db, game));

  useEffect(() => {
    if (ready) return;
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  const places = useMemo(
    () => (ready ? listPlaces(db, game) : []),
    [db, game, ready],
  );
  const names = useMemo(
    () => new Map(listPokemon(db).map((p) => [p.id, p.name])),
    [db],
  );

  const q = deferredQuery.trim().toLowerCase();
  // A query that names a Pokémon also finds the places it lives in.
  const matchingIds = useMemo(
    () =>
      q
        ? [...names]
            .filter(([, n]) => n.toLowerCase().includes(q))
            .map(([id]) => id)
        : EMPTY_IDS,
    [names, q],
  );
  const sections = useMemo(() => {
    const shown = q
      ? places.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.pokemonIds.some((id) => matchingIds.includes(id)),
        )
      : places;
    return (["route", "town", "other"] as PlaceKind[])
      .map((kind) => ({
        kind,
        title: PLACE_KIND_TITLES[kind],
        data: shown.filter((p) => p.kind === kind),
      }))
      .filter((s) => s.data.length > 0);
  }, [places, q, matchingIds]);

  return (
    <View className="flex-1">
      <Stack.Screen options={{ title: "Wild Pokémon" }} />
      <SectionList
        sections={sections}
        keyExtractor={(p) => String(p.id)}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews={Platform.OS === "android"}
        // NativeWind doesn't style a SectionList's content container on web.
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
        ListHeaderComponent={
          <View className="flex-row items-center gap-2.5 pb-2 pt-2">
            <SearchField
              value={query}
              onChange={setQuery}
              placeholder="Place or Pokémon"
              clearable
              className="flex-1"
            />
            <GamePicker compact />
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View className="pb-2 pt-5">
            <SectionTitle>{section.title}</SectionTitle>
          </View>
        )}
        renderItem={({ item, index, section }) => (
          <PlaceRow
            place={item}
            first={index === 0}
            last={index === section.data.length - 1}
            highlight={matchingIds}
          />
        )}
        ListEmptyComponent={
          ready ? (
            <Text className="p-8 text-center text-body text-ink-muted">
              {q
                ? `Nothing in ${GAME_INFO[game].name} matches “${query}”.`
                : `No places with Pokémon in ${GAME_INFO[game].name}.`}
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}
