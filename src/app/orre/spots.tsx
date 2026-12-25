import { Link, Stack } from "expo-router";
import { useMemo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import type { SpeciesOption } from "@/components/orre/use-chamber";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  Label,
  SectionTitle,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import { listSpecies } from "@/db/team-queries";
import { POKE_SPOTS } from "@/lib/poke-spots";

/** Pokémon XD's wild Pokémon, and what Duking trades for the rarest ones. */
export default function PokeSpotsScreen() {
  const db = useDb();
  const species = useMemo(
    () => new Map(listSpecies(db).map((p) => [p.id, p])),
    [db],
  );
  return (
    <ScrollView contentContainerClassName="gap-3 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: "Poké Spots" }} />
      <Text className="px-1 text-callout text-ink-muted">
        The only wild Pokémon in Pokémon XD. Leave Poké Snacks at a spot and
        come back when the P★DA says one has turned up. Munchlax and Bonsly can
        come too, but can’t be caught.
      </Text>
      {POKE_SPOTS.map((spot) => {
        const wanted = species.get(spot.trade.wantsId);
        const given = species.get(spot.trade.givesId);
        return (
          <View key={spot.name} className="gap-2 pt-2">
            <SectionTitle>{spot.name}</SectionTitle>
            <Card>
              {spot.wild.map((w, i) => (
                <View key={w.pokemonId}>
                  {i > 0 && <Divider className="mx-4" />}
                  <SpeciesRow
                    pokemon={species.get(w.pokemonId)}
                    detail={`Lv ${w.minLevel}–${w.maxLevel}`}
                    aside={`${w.rate}%`}
                  />
                </View>
              ))}
            </Card>
            <Card>
              <Label className="px-4 pt-3">
                {`Duking in Pyrite Town, for a ${wanted?.name}`}
              </Label>
              <SpeciesRow
                pokemon={given}
                detail={`Knows ${spot.trade.moves.join(", ")}`}
                aside={`Lv ${spot.trade.level}`}
              />
            </Card>
          </View>
        );
      })}
      <Text className="px-1 pt-3 text-caption text-ink-subtle">
        Levels and odds from the US version of Pokémon XD; other versions may
        differ. Duking’s trades are from Bulbapedia and Serebii.
      </Text>
    </ScrollView>
  );
}

function SpeciesRow({
  pokemon,
  detail,
  aside,
}: {
  pokemon: SpeciesOption | undefined;
  detail: string;
  aside: string;
}) {
  if (!pokemon) return null;
  return (
    <Link
      href={{ pathname: "/pokemon/[id]", params: { id: pokemon.id } }}
      asChild
    >
      <Pressable className="flex-row items-center gap-3 px-4 py-1.5 active:bg-sunken">
        <Sprite id={pokemon.id} size={48} game="emerald" />
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-1.5">
            <Text className="text-body font-semibold text-ink">
              {pokemon.name}
            </Text>
            <TypeDot type={pokemon.type1} size={16} />
            {pokemon.type2 && <TypeDot type={pokemon.type2} size={16} />}
          </View>
          <Text className="text-caption text-ink-subtle">{detail}</Text>
        </View>
        <Text
          className="text-callout font-semibold text-ink-muted"
          style={TABULAR}
        >
          {aside}
        </Text>
        <Chevron />
      </Pressable>
    </Link>
  );
}
