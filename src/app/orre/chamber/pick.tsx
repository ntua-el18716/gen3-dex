import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { useChamber } from "@/components/orre/use-chamber";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Divider, SearchField, Segmented } from "@/components/ui";
import { RING_SIZE, withRingSlot, withSet } from "@/lib/purify-chamber";

/** Chooses the Shadow Pokémon of a Set, or one of the four around it. */
export default function ChamberPickScreen() {
  const params = useLocalSearchParams<{ set: string; slot: string }>();
  const { sets, replaceSets, species, shadows, byId, inXd } = useChamber();
  const [query, setQuery] = useState("");
  const [onlyXd, setOnlyXd] = useState(true);
  const index = Number(params.set) - 1;
  const forShadow = params.slot === "shadow";
  const slot = Number(params.slot);
  const set = sets[index];
  const validSlot =
    forShadow || (Number.isInteger(slot) && slot >= 0 && slot < RING_SIZE);
  if (!set || !validSlot) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Choose Pokémon" }} />
        <Text className="text-body text-ink-muted">
          Nothing to choose here.
        </Text>
      </View>
    );
  }

  const current = forShadow ? set.shadowId : set.ring[slot];
  const usedIn = new Map(
    sets.flatMap((s, i) =>
      [s.shadowId, ...s.ring].flatMap((id) =>
        id === null || i === index ? [] : [[id, i + 1] as const],
      ),
    ),
  );
  const q = query.trim().toLowerCase();
  const options = (
    forShadow
      ? shadows.flatMap((s) => byId.get(s.pokemonId) ?? [])
      : species.filter((p) => !onlyXd || inXd.has(p.id))
  ).filter((p) => p.name.toLowerCase().includes(q));

  const choose = (id: number | null) => {
    replaceSets(
      forShadow
        ? withSet(sets, index, { shadowId: id })
        : withRingSlot(sets, index, slot, id),
    );
    router.back();
  };

  return (
    <View className="flex-1 bg-canvas">
      <Stack.Screen
        options={{ title: forShadow ? "Shadow Pokémon" : "Choose Pokémon" }}
      />
      <View className="gap-2.5 px-4 pb-3 pt-2">
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search"
          clearable
        />
        {!forShadow && (
          <Segmented
            options={[
              { value: 1, label: "In Pokémon XD" },
              { value: 0, label: "All" },
            ]}
            value={onlyXd ? 1 : 0}
            onChange={(v) => setOnlyXd(v === 1)}
            fill
            small
          />
        )}
      </View>
      <FlatList
        data={options}
        keyExtractor={(p) => String(p.id)}
        initialNumToRender={16}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 40 }}
        ItemSeparatorComponent={() => <Divider className="ml-4" />}
        ListHeaderComponent={
          current !== null && !q ? (
            <Pressable
              onPress={() => choose(null)}
              className="min-h-12 justify-center px-4 active:bg-sunken"
            >
              <Text className="text-body font-semibold text-ink-muted">
                Leave this place empty
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item: p }) => {
          const other = usedIn.get(p.id);
          return (
            <Pressable
              onPress={() => choose(p.id)}
              className={`min-h-14 flex-row items-center gap-3 px-4 py-1.5 active:bg-sunken ${
                p.id === current ? "bg-accent/10" : ""
              }`}
            >
              <Sprite id={p.id} size={44} game="emerald" />
              <View className="flex-1 flex-row items-center gap-1.5">
                <Text className="text-body font-semibold text-ink">
                  {p.name}
                </Text>
                <TypeDot type={p.type1} size={16} />
                {p.type2 && <TypeDot type={p.type2} size={16} />}
              </View>
              {other !== undefined && (
                <Text className="text-caption text-ink-subtle">
                  In Set {other}
                </Text>
              )}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text className="p-8 text-center text-body text-ink-muted">
            {`Nothing matches “${query.trim()}”.`}
          </Text>
        }
      />
    </View>
  );
}
