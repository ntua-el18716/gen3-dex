import { Link } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import type { PokemonListItem } from "@/db/queries";
import { spriteColors } from "@/generated/sprite-colors";
import { CARD_SPRITE } from "@/lib/app-info";
import type { ListLayout } from "@/state/list-layout";
import { hexToRgb, mix, typeColor, vivid } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

import { ScalePressable } from "./motion";
import { PokeballIcon, PokeballMark } from "./pokeball-mark";
import { Sprite } from "./sprite";
import { TypeBadge } from "./type-badge";
import { TABULAR } from "./ui";

/** Width of the sprite's column, whatever its size. */
const SPRITE_COLUMN = 92;

/** Card height plus the gap around it; every row is exactly this tall. */
export const ROW_HEIGHT = 80;

export function dexNumber(id: number) {
  return `#${String(id).padStart(3, "0")}`;
}

/**
 * What the cards are tinted with: the Pokémon's own colours (taken from its
 * sprite, see scripts/sprites/build-sprite-colors.ts) or its types' colours.
 */
const TINT: "sprite" | "type" = "sprite";

/**
 * The card's background: one colour fading into a second, blended over the
 * surface so it works in both themes.
 */
export function useTypeGradient(
  pokemon: Pick<PokemonListItem, "id" | "type1" | "type2">,
) {
  const { surface } = usePalette();
  const own = TINT === "sprite" ? spriteColors[pokemon.id] : undefined;
  const [first, second] = own
    ? // Brought up to the strength of the type colours, so the fade shows.
      [vivid(hexToRgb(own[0])), vivid(hexToRgb(own[1]))]
    : [
        hexToRgb(typeColor(pokemon.type1)),
        hexToRgb(typeColor(pokemon.type2 ?? pokemon.type1)),
      ];
  return [mix(first, surface, 0.3), mix(second, surface, 0.14)] as const;
}

export const SHINY_GOLD = "#E2B33C";

/**
 * Quiet inline caught / shiny toggles for list rows and grid cards.
 * Unmarked icons sit at low opacity so they stay out of the way while browsing,
 * and light up in accent / gold when marked.
 */
export function TrackerMarks({
  id,
  name,
  caught,
  shiny,
  onToggleCaught,
  onToggleShiny,
}: {
  id: number;
  name: string;
  caught: boolean;
  shiny: boolean;
  onToggleCaught?: (id: number) => void;
  onToggleShiny?: (id: number) => void;
}) {
  const colors = useColors();
  if (!onToggleCaught && !onToggleShiny) {
    if (!caught && !shiny) return null;
    return (
      <View className="flex-row items-center gap-1">
        {caught && <PokeballIcon size={15} color={colors.accent} filled />}
        {shiny && (
          <SymbolView
            name={{
              ios: "sparkles",
              android: "auto_awesome",
              web: "auto_awesome",
            }}
            tintColor={SHINY_GOLD}
            size={15}
          />
        )}
      </View>
    );
  }

  return (
    <View className="flex-row items-center gap-0.5">
      {onToggleCaught && (
        <Pressable
          onPress={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleCaught(id);
          }}
          hitSlop={6}
          role="checkbox"
          aria-checked={caught}
          aria-label={`Mark ${name} caught`}
          className="h-7 w-7 items-center justify-center rounded-full active:opacity-50"
          style={{ opacity: caught ? 1 : 0.34 }}
        >
          <PokeballIcon
            size={17}
            color={caught ? colors.accent : colors["ink-muted"]}
            filled={caught}
          />
        </Pressable>
      )}
      {onToggleShiny && (
        <Pressable
          onPress={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleShiny(id);
          }}
          hitSlop={6}
          role="checkbox"
          aria-checked={shiny}
          aria-label={`Mark ${name} shiny`}
          className="h-7 w-7 items-center justify-center rounded-full active:opacity-50"
          style={{ opacity: shiny ? 1 : 0.32 }}
        >
          <SymbolView
            name={{
              ios: "sparkles",
              android: "auto_awesome",
              web: "auto_awesome",
            }}
            tintColor={shiny ? SHINY_GOLD : colors["ink-muted"]}
            size={16}
          />
        </Pressable>
      )}
    </View>
  );
}

/** What a Pokédex row and a grid card both show. */
export type PokemonCardProps = {
  pokemon: Pick<PokemonListItem, "id" | "type1" | "type2">;
  /** What the card says: a form's name differs from its species'. */
  name: string;
  /** The Pokédex number to show: National or regional. */
  number: number;
  /** Whose caught and shiny marks these are (a form counts as its species). */
  speciesId: number;
  /** A short extra, e.g. "Speed 180" when sorting by Speed. */
  note?: string | null;
  caught?: boolean;
  shiny?: boolean;
  onToggleCaught?: (speciesId: number) => void;
  onToggleShiny?: (speciesId: number) => void;
};

/** One Pokémon in the phone list: a card washed in its own colours. */
export const PokemonRow = memo(function PokemonRow({
  pokemon,
  layout,
  name,
  number,
  speciesId,
  note,
  caught = false,
  shiny = false,
  onToggleCaught,
  onToggleShiny,
}: PokemonCardProps & { layout: ListLayout }) {
  const colors = useColors();
  const gradient = useTypeGradient(pokemon);
  const left = layout === "sprite-left";
  return (
    <View className="px-4 py-1" style={{ height: ROW_HEIGHT }}>
      {/* asChild: Link passes its press handling to the Pressable. */}
      <Link
        href={{ pathname: "/pokemon/[id]", params: { id: pokemon.id } }}
        asChild
      >
        <ScalePressable
          scaleTo={0.98}
          containerStyle={{ flex: 1 }}
          android_ripple={{ color: colors.sunken, foreground: true }}
          className="flex-1 overflow-hidden rounded-card active:opacity-85"
        >
          <LinearGradient
            colors={gradient}
            // The colour runs away from the sprite.
            start={left ? { x: 1, y: 0.3 } : { x: 0, y: 0.3 }}
            end={left ? { x: 0, y: 0.7 } : { x: 1, y: 0.7 }}
            style={{ position: "absolute", inset: 0 }}
          />
          <PokeballMark
            size={96}
            style={{
              position: "absolute",
              top: -12,
              [left ? "left" : "right"]: -16,
            }}
          />
          <View
            className={`flex-1 items-center ${left ? "flex-row-reverse pr-4" : "flex-row pl-4"}`}
          >
            <View className="flex-1 gap-1">
              <View className="flex-row items-baseline gap-2">
                <Text
                  className="shrink text-headline font-bold text-ink"
                  numberOfLines={1}
                >
                  {name}
                </Text>
                <Text
                  className="text-caption font-semibold text-ink-subtle"
                  style={TABULAR}
                >
                  {dexNumber(number)}
                </Text>
              </View>
              <View className="flex-row items-center justify-between gap-2">
                <View className="flex-row items-center gap-1.5">
                  <TypeBadge type={pokemon.type1} small />
                  {pokemon.type2 && <TypeBadge type={pokemon.type2} small />}
                  {note && (
                    <Text
                      className="text-caption font-semibold text-ink-muted"
                      style={TABULAR}
                    >
                      {note}
                    </Text>
                  )}
                </View>
                <TrackerMarks
                  id={speciesId}
                  name={name}
                  caught={caught}
                  shiny={shiny}
                  onToggleCaught={onToggleCaught}
                  onToggleShiny={onToggleShiny}
                />
              </View>
            </View>
            <View
              style={{
                marginHorizontal: (SPRITE_COLUMN - CARD_SPRITE.size) / 2,
                marginVertical: -CARD_SPRITE.overlap,
              }}
            >
              <Sprite id={pokemon.id} size={CARD_SPRITE.size} shiny={shiny} />
            </View>
          </View>
        </ScalePressable>
      </Link>
    </View>
  );
});
