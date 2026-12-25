import { Link } from "expo-router";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";

import { Card, Chevron, Divider, SectionTitle } from "@/components/ui";
import { useDb } from "@/db";
import { getShadowsOf } from "@/db/shadow-queries";
import { ORRE_GAME_NAMES } from "@/lib/shadow";
import { useGameCube } from "@/state/gamecube";

/** On a Pokémon's Where tab: the GameCube games that have it as a Shadow Pokémon. */
export function ShadowWhere({ pokemonId }: { pokemonId: number }) {
  const db = useDb();
  const { showGameCube } = useGameCube();
  const shadows = useMemo(
    () => (showGameCube ? getShadowsOf(db, pokemonId) : []),
    [db, pokemonId, showGameCube],
  );
  if (shadows.length === 0) return null;
  return (
    <View className="mt-4 gap-2">
      <SectionTitle>On GameCube</SectionTitle>
      <Card>
        {shadows.map((s, i) => (
          <View key={s.id}>
            {i > 0 && <Divider className="mx-4" />}
            <Link
              href={{ pathname: "/orre/[id]", params: { id: s.id } }}
              asChild
            >
              <Pressable className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken">
                <View className="flex-1 gap-0.5">
                  <Text className="text-body font-semibold text-ink">
                    Shadow in {ORRE_GAME_NAMES[s.game]}
                  </Text>
                  <Text className="text-callout text-ink-muted">
                    {s.places[0]} · Lv {s.level} ·{" "}
                    {s.battleLevel === null ? "Gift from " : ""}
                    {s.trainerClass} {s.trainerName}
                  </Text>
                </View>
                <Chevron />
              </Pressable>
            </Link>
          </View>
        ))}
      </Card>
    </View>
  );
}
