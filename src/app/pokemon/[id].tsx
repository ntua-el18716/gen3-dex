import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CollapsiblePager } from "@/components/collapsible-pager";
import { ShadowWhere } from "@/components/orre/shadow-where";
import { EvolutionPage } from "@/components/pokemon/evolution-page";
import { heroMetrics, HeroHeader } from "@/components/pokemon/hero-header";
import { LocationsPage } from "@/components/pokemon/locations-page";
import { MovesPage } from "@/components/pokemon/moves-page";
import {
  OverviewPage,
  type DeoxysForm,
} from "@/components/pokemon/overview-page";
import { useDb } from "@/db";
import {
  getEvolutionChain,
  getFoundGames,
  getLearnset,
  getLocations,
  getPokedexEntries,
  getPokemonDetail,
  getStaticEncounters,
} from "@/db/queries";
import type { Game, PokemonType } from "@/db/schema";
import type { CastformForm } from "@/generated/sprites";
import { useCurrentGame } from "@/state/current-game";

/** On big screens the page is a centred column this wide. */
const MAX_WIDTH = 768;
const TABS = ["Overview", "Moves", "Evolution", "Where"];

const CASTFORM_FORM_META: Record<
  CastformForm,
  { type1: PokemonType; formName: string | null }
> = {
  normal: { type1: "normal", formName: null },
  sunny: { type1: "fire", formName: "Sunny Form" },
  rainy: { type1: "water", formName: "Rainy Form" },
  snowy: { type1: "ice", formName: "Snowy Form" },
};

const DEOXYS_FORM_GAME: Record<DeoxysForm, Game> = {
  normal: "ruby",
  attack: "firered",
  defense: "leafgreen",
  speed: "emerald",
};

function defaultDeoxysForm(game: Game): DeoxysForm {
  if (game === "firered") return "attack";
  if (game === "leafgreen") return "defense";
  if (game === "emerald") return "speed";
  return "normal";
}

export default function PokemonScreen() {
  // The [id] in the file name: /pokemon/25 gives { id: "25" }.
  const { id } = useLocalSearchParams<{ id: string }>();
  const dexNumber = Number(id);
  const db = useDb();
  const { game } = useCurrentGame();
  const insets = useSafeAreaInsets();
  const width = Math.min(useWindowDimensions().width, MAX_WIDTH);

  const [castformPick, setCastformPick] = useState<{
    id: number;
    form: CastformForm;
  }>({ id: dexNumber, form: "normal" });
  const castformForm: CastformForm =
    dexNumber === 351 && castformPick.id === 351 ? castformPick.form : "normal";

  const [deoxysPick, setDeoxysPick] = useState<{
    game: Game;
    form: DeoxysForm;
  } | null>(null);
  const deoxysForm: DeoxysForm =
    dexNumber === 386 && deoxysPick?.game === game
      ? deoxysPick.form
      : defaultDeoxysForm(game);
  const effectiveFormGame: Game =
    dexNumber === 386 ? DEOXYS_FORM_GAME[deoxysForm] : game;

  const basePokemon = useMemo(
    () => getPokemonDetail(db, dexNumber, effectiveFormGame),
    [db, dexNumber, effectiveFormGame],
  );
  const pokemon = useMemo(() => {
    if (!basePokemon) return null;
    if (dexNumber !== 351 || castformForm === "normal") return basePokemon;
    const meta = CASTFORM_FORM_META[castformForm];
    return {
      ...basePokemon,
      type1: meta.type1,
      type2: null,
      formName: meta.formName,
    };
  }, [basePokemon, dexNumber, castformForm]);
  const entries = useMemo(
    () => getPokedexEntries(db, dexNumber),
    [db, dexNumber],
  );
  const learnset = useMemo(
    () => getLearnset(db, dexNumber, effectiveFormGame),
    [db, dexNumber, effectiveFormGame],
  );
  const chain = useMemo(
    () => (pokemon ? getEvolutionChain(db, dexNumber) : null),
    [db, dexNumber, pokemon],
  );
  const places = useMemo(
    () => getLocations(db, dexNumber, game),
    [db, dexNumber, game],
  );
  const oneTime = useMemo(
    () => getStaticEncounters(db, dexNumber, game),
    [db, dexNumber, game],
  );
  const foundIn = useMemo(() => getFoundGames(db, dexNumber), [db, dexNumber]);

  if (!pokemon || !chain) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Not found" }} />
        <Text className="text-ink-muted">No Pokémon #{id}.</Text>
      </View>
    );
  }

  const { height, collapse } = heroMetrics(insets.top);
  return (
    <View className="flex-1 self-center" style={{ width }}>
      {/* The hero header replaces the navigator's. */}
      <Stack.Screen options={{ headerShown: false, title: pokemon.name }} />
      <CollapsiblePager
        // A new Pokémon (e.g. opened from its evolution line) starts on the
        // first page, expanded.
        key={dexNumber}
        width={width}
        headerHeight={height}
        collapse={collapse}
        pages={[
          {
            key: "overview",
            content: (
              <OverviewPage
                pokemon={pokemon}
                entries={entries}
                game={game}
                castformForm={castformForm}
                onSelectCastformForm={(form) =>
                  setCastformPick({ id: dexNumber, form })
                }
                deoxysForm={deoxysForm}
                onSelectDeoxysForm={(form) => setDeoxysPick({ game, form })}
              />
            ),
          },
          {
            key: "moves",
            content: (
              <MovesPage
                pokemonId={pokemon.id}
                sections={learnset}
                game={effectiveFormGame}
              />
            ),
          },
          {
            key: "evolution",
            content: <EvolutionPage chain={chain} currentId={dexNumber} />,
          },
          {
            key: "where",
            content: (
              <LocationsPage
                pokemonId={pokemon.id}
                places={places}
                oneTime={oneTime}
                game={game}
                foundIn={foundIn}
                more={<ShadowWhere pokemonId={pokemon.id} />}
              />
            ),
          },
        ]}
        renderHeader={(props) => (
          <HeroHeader
            {...props}
            pokemon={pokemon}
            spriteGame={effectiveFormGame}
            castformForm={castformForm}
            tabs={TABS}
            top={insets.top}
            width={width}
          />
        )}
      />
    </View>
  );
}
