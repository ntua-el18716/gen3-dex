import { Link } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { memo } from "react";
import { Text, View } from "react-native";

import { GRID_SPRITE } from "@/lib/app-info";
import { useColors } from "@/theme/theme";

import { ScalePressable } from "./motion";
import { PokeballMark } from "./pokeball-mark";
import {
  dexNumber,
  TrackerMarks,
  useTypeGradient,
  type PokemonCardProps,
} from "./pokemon-row";
import { Sprite } from "./sprite";
import { TypeBadge } from "./type-badge";

/** One Pokémon in the wide-screen grid: a tile that opens its page. */
export const PokemonCard = memo(function PokemonCard({
  pokemon,
  width,
  name,
  number,
  speciesId,
  note,
  caught = false,
  shiny = false,
  onToggleCaught,
  onToggleShiny,
}: PokemonCardProps & { width: number }) {
  const colors = useColors();
  const gradient = useTypeGradient(pokemon);
  return (
    <Link
      href={{ pathname: "/pokemon/[id]", params: { id: pokemon.id } }}
      asChild
    >
      <ScalePressable
        scaleTo={0.97}
        containerStyle={{ width }}
        android_ripple={{ color: colors.sunken, foreground: true }}
        className="overflow-hidden rounded-card active:opacity-85"
      >
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: "absolute", inset: 0 }}
        />
        <View className="items-center overflow-hidden py-2">
          <PokeballMark
            size={150}
            style={{ position: "absolute", right: -30, bottom: -30 }}
          />
          <View className="w-full flex-row items-center justify-between pl-3 pr-1.5">
            <Text className="text-caption font-semibold text-ink-subtle">
              {dexNumber(number)}
            </Text>
            {note && (
              <Text className="text-caption font-semibold text-ink-muted">
                {note}
              </Text>
            )}
            <TrackerMarks
              id={speciesId}
              name={name}
              caught={caught}
              shiny={shiny}
              onToggleCaught={onToggleCaught}
              onToggleShiny={onToggleShiny}
            />
          </View>
          {/* The sprite may overlap the marks above: taps go through it. */}
          <View
            pointerEvents="none"
            style={{ marginVertical: -GRID_SPRITE.overlap }}
          >
            <Sprite id={pokemon.id} size={GRID_SPRITE.size} shiny={shiny} />
          </View>
        </View>
        <View className="items-center gap-2 px-2 py-3">
          <Text className="text-headline font-bold text-ink" numberOfLines={1}>
            {name}
          </Text>
          <View className="flex-row gap-1">
            <TypeBadge type={pokemon.type1} small />
            {pokemon.type2 && <TypeBadge type={pokemon.type2} small />}
          </View>
        </View>
      </ScalePressable>
    </Link>
  );
});
