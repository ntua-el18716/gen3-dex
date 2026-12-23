import { Link, Stack, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { PokemonLinkRow } from "@/components/reference/pokemon-link-row";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  SectionTitle,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import { getEggMoveBreeding } from "@/db/breeding-queries";
import { GENERATION } from "@/lib/app-info";
import {
  DITTO_ID,
  formatEggGroups,
  formatFatherLearn,
  type BreedingChain,
  type BreedingSpecies,
  type DirectFather,
} from "@/lib/breeding";
import { GAME_INFO } from "@/lib/games";
import { useCurrentGame } from "@/state/current-game";

/**
 * How to breed an egg move onto a Pokémon in the current game:
 * required mother/incense, direct fathers, Smeargle Sketch, or multi-step
 * breeding chains. Opened with ?pokemon=<id>&move=<id>.
 */
export default function BreedScreen() {
  const params = useLocalSearchParams<{
    pokemon?: string;
    move?: string;
    game?: string;
  }>();
  const pokemonId = Number(params.pokemon);
  const moveId = Number(params.move);
  const db = useDb();
  const { game: currentGame } = useCurrentGame();
  const game =
    params.game && params.game in GAME_INFO
      ? (params.game as keyof typeof GAME_INFO)
      : currentGame;

  const detail = useMemo(
    () =>
      pokemonId && moveId
        ? getEggMoveBreeding(db, pokemonId, moveId, game)
        : null,
    [db, pokemonId, moveId, game],
  );

  if (!detail) {
    return (
      <View className="flex-1 items-center justify-center p-6">
        <Stack.Screen options={{ title: "How to breed" }} />
        <Text className="text-center text-body text-ink-muted">
          No egg move breeding data for this combination.
        </Text>
      </View>
    );
  }

  const gameName = GAME_INFO[game].name;
  const { target, mother, move, directFathers, smeargleFather, chains } =
    detail;
  const needsEvolution = mother.eggSpecies.id !== target.id;
  const smeargleOnly = directFathers.length === 0 && smeargleFather !== null;

  const fatherSub = (f: DirectFather) => {
    const parts: string[] = [];
    if (f.learn.learnedFrom) parts.push(`From ${f.learn.learnedFrom}`);
    parts.push(f.inGame ? `In ${gameName}` : "Trade from another game");
    return parts.join(" · ");
  };

  return (
    <ScrollView contentContainerClassName="gap-4 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: "How to breed" }} />

      {/* Target Pokémon + move + mother instructions */}
      <Card className="gap-3.5 p-4">
        <View className="flex-row items-center gap-3">
          <Link
            href={{ pathname: "/pokemon/[id]", params: { id: target.id } }}
            asChild
          >
            <Pressable className="active:opacity-70">
              <Sprite id={target.id} size={60} />
            </Pressable>
          </Link>
          <View className="flex-1 gap-1">
            <Text className="text-headline font-bold text-ink">
              {target.name}
            </Text>
            <Link
              href={{ pathname: "/move/[id]", params: { id: move.id } }}
              asChild
            >
              <Pressable className="flex-row items-center gap-2 self-start active:opacity-70">
                <TypeBadge type={move.type} />
                <Text className="text-body font-semibold text-accent">
                  {move.name}
                </Text>
                <Chevron />
              </Pressable>
            </Link>
            {mother.eggGroups.length > 0 && (
              <Text className="text-caption text-ink-subtle">
                Egg group: {formatEggGroups(mother.eggGroups)}
              </Text>
            )}
          </View>
        </View>

        <Divider />

        <View className="gap-1.5">
          <Text className="text-body text-ink">{mother.note}</Text>
          {needsEvolution && (
            <Text className="text-callout text-ink-muted">
              Hatches as {mother.eggSpecies.name} — evolve it into {target.name}
              .
            </Text>
          )}
          <View className="flex-row flex-wrap gap-1.5 pt-1">
            {mother.incense && <Tag>{`Hold ${mother.incense}`}</Tag>}
            {mother.dittoOnly ? (
              <Tag>Ditto breeding</Tag>
            ) : (
              <Tag>The father passes egg moves</Tag>
            )}
          </View>
        </View>
      </Card>

      <GamePicker />

      {/* Impossible in this game */}
      {detail.impossible && (
        <Card className="gap-2 p-4">
          <Text className="text-body font-semibold text-ink">
            Can&apos;t be bred in {gameName}
          </Text>
          <Text className="text-callout text-ink-muted">
            {mother.dittoOnly
              ? `None of ${mother.eggSpecies.name}'s evolutions learn ${move.name} in ${gameName}.`
              : `No compatible male Pokémon (or breeding chain) can pass ${move.name} in ${gameName}.`}
          </Text>
          {detail.otherGames.length > 0 ? (
            <Text className="text-callout font-medium text-accent">
              Available in{" "}
              {detail.otherGames.map((g) => GAME_INFO[g].name).join(", ")} —
              switch games above to see how.
            </Text>
          ) : (
            <Text className="text-caption text-ink-subtle">
              No compatible breeding chain exists in any Gen {GENERATION} game.
            </Text>
          )}
        </Card>
      )}

      {/* Direct fathers (or Ditto fathers for Tyrogue) */}
      {directFathers.length > 0 && (
        <View className="gap-2">
          <SectionTitle>
            {mother.dittoOnly ? "Breed with Ditto" : "Direct fathers"}
          </SectionTitle>
          <Text className="px-1 text-callout text-ink-muted">
            {mother.dittoOnly
              ? `Pair a male parent that knows ${move.name} with Ditto.`
              : `Pair a male parent that knows ${move.name} with a female ${mother.mothers[0]?.name ?? target.name}.`}
          </Text>
          <View>
            {directFathers.map((f, i) => (
              <PokemonLinkRow
                key={f.species.id}
                pokemonId={f.species.id}
                name={f.species.name}
                type1={f.species.type1}
                type2={f.species.type2}
                sub={fatherSub(f)}
                first={i === 0}
                last={i === directFathers.length - 1}
                right={
                  <Text
                    className="text-callout font-semibold text-ink-muted"
                    style={TABULAR}
                  >
                    {formatFatherLearn(f.learn)}
                  </Text>
                }
              />
            ))}
          </View>
          {mother.dittoOnly && (
            <Link
              href={{ pathname: "/pokemon/[id]", params: { id: DITTO_ID } }}
              asChild
            >
              <Pressable className="flex-row items-center gap-2 px-1 pt-1 active:opacity-70">
                <Sprite id={DITTO_ID} size={28} />
                <Text className="text-callout font-medium text-accent">
                  Where to find Ditto
                </Text>
              </Pressable>
            </Link>
          )}
        </View>
      )}

      {/* Smeargle direct Sketch (Field egg group) */}
      {smeargleFather && (
        <View className="gap-2">
          <SectionTitle>
            {smeargleOnly ? "Via Smeargle (Sketch)" : "Or via Smeargle"}
          </SectionTitle>
          <Text className="px-1 text-callout text-ink-muted">
            {smeargleOnly
              ? `No other Field-group father learns ${move.name} directly — Sketch it onto a male Smeargle in battle.`
              : `Since ${mother.mothers[0]?.name ?? target.name} is in the Field egg group, a male Smeargle can also Sketch ${move.name} and pass it directly.`}
          </Text>
          <PokemonLinkRow
            pokemonId={smeargleFather.species.id}
            name={smeargleFather.species.name}
            type1={smeargleFather.species.type1}
            type2={smeargleFather.species.type2}
            sub={
              smeargleFather.inGame
                ? `Sketch in battle · In ${gameName}`
                : "Sketch in battle · Trade from another game"
            }
            first
            last
            right={
              <Text className="text-callout font-semibold text-ink-muted">
                Sketch
              </Text>
            }
          />
        </View>
      )}

      {/* Multi-step chain breeding */}
      {chains.length > 0 && (
        <View className="gap-2.5">
          <SectionTitle>Chain breeding</SectionTitle>
          <Text className="px-1 text-callout text-ink-muted">
            {directFathers.length > 0
              ? `No direct father is obtainable in ${gameName}. You can chain-breed instead:`
              : chains[0]!.usesSmeargle
                ? `Requires Sketching ${move.name} onto a male Smeargle, then chain-breeding:`
                : `No compatible father learns ${move.name} directly — pass it through another species first:`}
          </Text>
          {chains.map((chain, idx) => (
            <ChainCard
              key={idx}
              chain={chain}
              moveName={move.name}
              gameName={gameName}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

function ChainCard({
  chain,
  moveName,
  gameName,
}: {
  chain: BreedingChain;
  moveName: string;
  gameName: string;
}) {
  return (
    <Card className="gap-3 p-3.5">
      <View className="flex-row items-center justify-between gap-2">
        <Text className="text-caption font-semibold text-ink-muted">
          {chain.steps.length}-step chain
        </Text>
        <View className="flex-row gap-1.5">
          {chain.usesSmeargle && <Tag>Uses Smeargle</Tag>}
          {chain.allInGame && <Tag>{`All in ${gameName}`}</Tag>}
        </View>
      </View>

      <View className="gap-2.5">
        {chain.steps.map((step, i) => {
          const isLast = i === chain.steps.length - 1;
          return (
            <View
              key={i}
              className={`gap-1.5 ${i > 0 ? "border-t border-line pt-2.5" : ""}`}
            >
              <View className="flex-row flex-wrap items-center gap-1.5">
                <View className="h-5 w-5 items-center justify-center rounded-full bg-sunken">
                  <Text
                    className="text-micro font-bold text-ink-muted"
                    style={TABULAR}
                  >
                    {i + 1}
                  </Text>
                </View>
                <SpeciesChip
                  species={step.father}
                  gender="♂"
                  detail={
                    step.learn
                      ? step.learn.learnedFrom
                        ? `${formatFatherLearn(step.learn)} (${step.learn.learnedFrom})`
                        : formatFatherLearn(step.learn)
                      : null
                  }
                />
                <Text className="text-caption font-bold text-ink-subtle">
                  ×
                </Text>
                <SpeciesChip
                  species={step.mother}
                  gender="♀"
                  detail={step.incense}
                />
              </View>
              <Text className="pl-6 text-caption text-ink-muted">
                {isLast
                  ? `→ Hatch ${step.hatches.name} with ${moveName}`
                  : step.evolveTo
                    ? `→ Hatch ♂ ${step.hatches.name}, then evolve to ${step.evolveTo.name}`
                    : `→ Hatch ♂ ${step.hatches.name}`}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function SpeciesChip({
  species,
  gender,
  detail,
}: {
  species: BreedingSpecies;
  gender: "♂" | "♀";
  detail: string | null;
}) {
  return (
    <Link
      href={{ pathname: "/pokemon/[id]", params: { id: species.id } }}
      asChild
    >
      <Pressable className="flex-row items-center gap-1 rounded-tile bg-sunken py-0.5 pl-1 pr-2 active:opacity-70">
        <Sprite id={species.id} size={28} />
        <Text className="text-caption font-semibold text-ink">
          {gender} {species.name}
        </Text>
        {detail && (
          <Text className="text-micro font-medium text-ink-subtle">
            · {detail}
          </Text>
        )}
      </Pressable>
    </Link>
  );
}
