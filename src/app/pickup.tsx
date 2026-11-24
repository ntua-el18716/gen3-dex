import { eq } from "drizzle-orm";
import { Link, Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { ItemIcon } from "@/components/item-icon";
import { PokemonLinkRow } from "@/components/reference/pokemon-link-row";
import { Chevron, Pills, SectionTitle, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import { getAbility } from "@/db/reference-queries";
import { ability } from "@/db/schema";
import {
  EMERALD_PICKUP,
  FRLG_PICKUP,
  RUBY_SAPPHIRE_PICKUP,
  type PickupSlot,
} from "@/generated/pickup";
import { useCurrentGame } from "@/state/current-game";

/**
 * Gen 3 Pickup item tables straight from pret's battle_script_commands.c:
 * - Emerald: 10 level brackets (Lv 1–10 … Lv 91–100), 9 common + 2 rare 1% slots.
 * - Ruby / Sapphire: flat 10-item table regardless of level.
 * - FireRed / LeafGreen: flat 16-item table regardless of level.
 */
export default function PickupScreen() {
  const db = useDb();
  const { game } = useCurrentGame();
  const [bracket, setBracket] = useState(0);

  const pickupMons = useMemo(() => {
    const row = db
      .select({ id: ability.id })
      .from(ability)
      .where(eq(ability.key, "ABILITY_PICKUP"))
      .get();
    return row ? (getAbility(db, row.id)?.pokemon ?? []) : [];
  }, [db]);

  const isEmerald = game === "emerald";
  const isFrlg = game === "firered" || game === "leafgreen";

  const slots: readonly PickupSlot[] = isEmerald
    ? EMERALD_PICKUP[bracket]!.slots
    : isFrlg
      ? FRLG_PICKUP
      : RUBY_SAPPHIRE_PICKUP;

  const note = isEmerald
    ? "In Emerald, Pickup depends on the Pokémon's level (10% chance after winning a battle when not holding an item). Lv 91–100 unlocks Leftovers and TM26 Earthquake."
    : isFrlg
      ? "In FireRed and LeafGreen, Pickup does not depend on level (10% chance after winning a battle). It mostly finds berries, plus TM10, PP Up, Rare Candy and Nugget."
      : "In Ruby and Sapphire, Pickup does not depend on level (10% chance after winning a battle) — even a Lv 2 Zigzagoon has a 10% chance for a Rare Candy.";

  return (
    <ScrollView contentContainerClassName="gap-4 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: "Pickup table" }} />
      <GamePicker />

      {isEmerald && (
        <Pills
          options={EMERALD_PICKUP.map((b, i) => ({
            value: i,
            label: `Lv ${b.minLevel}–${b.maxLevel}`,
          }))}
          value={bracket}
          onChange={setBracket}
        />
      )}

      <Text className="px-1 text-callout text-ink-muted">{note}</Text>

      <View className="gap-2">
        <SectionTitle>
          {isEmerald
            ? `Lv ${EMERALD_PICKUP[bracket]!.minLevel}–${EMERALD_PICKUP[bracket]!.maxLevel} drops`
            : "Possible drops"}
        </SectionTitle>
        <View>
          {slots.map((slot, i) => (
            <Link
              key={`${slot.itemId}-${slot.rare ? "r" : "c"}-${i}`}
              href={{ pathname: "/item/[id]", params: { id: slot.itemId } }}
              asChild
            >
              <Pressable
                className={`flex-row items-center gap-3 bg-surface px-4 py-2.5 active:bg-sunken ${
                  i === 0 ? "rounded-t-card" : ""
                } ${i === slots.length - 1 ? "rounded-b-card" : "border-b border-line"}`}
              >
                <ItemIcon id={slot.itemId} size={32} />
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text
                      className="shrink text-body font-semibold text-ink"
                      numberOfLines={1}
                    >
                      {slot.name}
                    </Text>
                    {slot.rare && <Tag>Rare</Tag>}
                  </View>
                  <View className="h-1.5 overflow-hidden rounded-full bg-sunken">
                    <View
                      className="h-full rounded-full bg-accent"
                      style={{
                        width: `${Math.min(100, (slot.rate / 30) * 100)}%`,
                      }}
                    />
                  </View>
                </View>
                <Text
                  className="w-10 text-right text-callout font-bold text-ink"
                  style={TABULAR}
                >
                  {slot.rate}%
                </Text>
                <Chevron />
              </Pressable>
            </Link>
          ))}
        </View>
      </View>

      {pickupMons.length > 0 && (
        <View className="gap-2">
          <SectionTitle>{`Pokémon with Pickup · ${pickupMons.length}`}</SectionTitle>
          <View>
            {pickupMons.map((p, i) => (
              <PokemonLinkRow
                key={p.pokemonId}
                {...p}
                first={i === 0}
                last={i === pickupMons.length - 1}
                sub={p.other ? `Or ${p.other}` : "Its only ability"}
              />
            ))}
          </View>
        </View>
      )}
    </ScrollView>
  );
}
