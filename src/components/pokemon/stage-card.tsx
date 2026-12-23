import { Link } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Text, View } from "react-native";

import { ScalePressable } from "@/components/motion";
import { PokeballMark } from "@/components/pokeball-mark";
import { dexNumber, useTypeGradient } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import type { PokemonType } from "@/db/schema";
import { STAGE_SPRITE } from "@/lib/app-info";

/** One stage of an evolution family; the Pokémon on screen has a border. */
export function StageCard({
  node,
  current,
}: {
  node: {
    id: number;
    name: string;
    type1: PokemonType;
    type2: PokemonType | null;
  };
  current: boolean;
}) {
  const gradient = useTypeGradient(node);
  const card = (
    <View
      className={`overflow-hidden rounded-card ${
        current ? "border-2 border-accent" : "border-2 border-transparent"
      }`}
    >
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0.3 }}
        end={{ x: 1, y: 0.7 }}
        style={{ position: "absolute", inset: 0 }}
      />
      <PokeballMark
        size={96}
        style={{ position: "absolute", left: -14, top: -12 }}
      />
      <View className="flex-row items-center gap-3 p-2 pr-3">
        <View style={{ marginVertical: -STAGE_SPRITE.overlap }}>
          <Sprite id={node.id} size={STAGE_SPRITE.size} />
        </View>
        <View className="flex-1 gap-1.5">
          <View className="flex-row items-baseline gap-2">
            <Text className="text-headline font-bold text-ink">
              {node.name}
            </Text>
            <Text className="text-caption font-semibold text-ink-subtle">
              {dexNumber(node.id)}
            </Text>
          </View>
          <View className="flex-row gap-1.5">
            <TypeBadge type={node.type1} small />
            {node.type2 && <TypeBadge type={node.type2} small />}
          </View>
        </View>
      </View>
    </View>
  );
  // The Pokémon already on screen isn't a link.
  if (current) return card;
  return (
    <Link href={{ pathname: "/pokemon/[id]", params: { id: node.id } }} asChild>
      <ScalePressable scaleTo={0.975} className="active:opacity-85">
        {card}
      </ScalePressable>
    </Link>
  );
}
