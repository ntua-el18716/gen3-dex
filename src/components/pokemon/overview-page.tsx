import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import {
  Card,
  Chevron,
  Divider,
  Label,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { PokeballIcon } from "@/components/pokeball-mark";
import { ItemLink } from "@/components/reference/item-link";
import { Sprite } from "@/components/sprite";
import { TypeBadge, TypeDot } from "@/components/type-badge";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import type { PokedexEntry, PokemonDetail } from "@/db/queries";
import type { Game, PokemonType, Stat } from "@/db/schema";
import type { CastformForm } from "@/generated/sprites";
import { captureChance } from "@/lib/catch-rate";
import { GAME_INFO, gamesLabel } from "@/lib/games";
import { HELD_CHANCE } from "@/lib/reference-labels";
import { femaleShare, genderLabel, titleCase } from "@/lib/pokemon-format";
import { DISPLAY_STATS, STAT_NAME } from "@/lib/stat-labels";
import { statRange } from "@/lib/stats";
import { defensiveProfile } from "@/lib/type-matchups";
import { useDexTracker } from "@/state/dex-tracker";
import { useColors } from "@/theme/theme";

const STAT_ROWS = DISPLAY_STATS.map((stat) => ({
  stat,
  label: STAT_NAME[stat],
}));

const EV_FIELDS: Record<Stat, keyof PokemonDetail> = {
  hp: "evHp",
  attack: "evAttack",
  defense: "evDefense",
  spAttack: "evSpAttack",
  spDefense: "evSpDefense",
  speed: "evSpeed",
};

/** One egg cycle is 256 steps in Gen 3. */
const STEPS_PER_EGG_CYCLE = 256;

/** The Overview tab: Pokédex text, stats, and values from the game's formulas. */
export function OverviewPage({
  pokemon,
  entries,
  game,
}: {
  pokemon: PokemonDetail;
  entries: PokedexEntry[];
  game: Game;
}) {
  const colors = useColors();
  const { isCaught, isShiny, toggleCaught, toggleShiny } = useDexTracker();
  const caught = isCaught(game, pokemon.id);
  const shiny = isShiny(game, pokemon.id);
  const evYield = STAT_ROWS.filter(
    ({ stat }) => (pokemon[EV_FIELDS[stat]] as number) > 0,
  )
    .map(({ stat, label }) => `${pokemon[EV_FIELDS[stat]]} ${label}`)
    .join(", ");
  const female = femaleShare(pokemon.genderRatio);
  const eggGroups = [pokemon.eggGroup1, pokemon.eggGroup2]
    .filter((g) => g !== null)
    .map(titleCase)
    .join(", ");
  // The current game's text leads; the other versions follow, quieter.
  const sorted = [...entries].sort(
    (a, b) => Number(b.games.includes(game)) - Number(a.games.includes(game)),
  );

  return (
    <View className="gap-6 px-4 pb-12 pt-5">
      <Card className="flex-row items-center gap-2 p-3">
        <Pressable
          onPress={() => toggleCaught(game, pokemon.id)}
          role="checkbox"
          aria-checked={caught}
          className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-tile py-2.5 active:opacity-70 ${
            caught ? "bg-accent" : "bg-sunken"
          }`}
        >
          <PokeballIcon
            size={17}
            color={caught ? colors["on-accent"] : colors["ink-muted"]}
            filled={caught}
          />
          <Text
            className={`text-callout font-semibold ${
              caught ? "text-on-accent" : "text-ink"
            }`}
          >
            {caught ? `Caught in ${GAME_INFO[game].short}` : "Mark caught"}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => toggleShiny(game, pokemon.id)}
          role="checkbox"
          aria-checked={shiny}
          className="flex-1 flex-row items-center justify-center gap-1.5 rounded-tile py-2.5 active:opacity-70"
          style={{ backgroundColor: shiny ? "#E2B33C" : colors.sunken }}
        >
          <SymbolView
            name={{
              ios: "sparkles",
              android: "auto_awesome",
              web: "auto_awesome",
            }}
            tintColor={shiny ? "#FFFFFF" : colors["ink-muted"]}
            size={16}
          />
          <Text
            className={`text-callout font-semibold ${
              shiny ? "text-white" : "text-ink"
            }`}
          >
            {shiny ? "Shiny caught" : "Mark shiny"}
          </Text>
        </Pressable>
      </Card>

      <View className="gap-2">
        <SectionTitle>Pokédex entry</SectionTitle>
        <Card>
          {sorted.map((entry, i) => {
            const current = entry.games.includes(game);
            return (
              <View key={entry.games.join()}>
                {i > 0 && <Divider className="ml-4" />}
                <View className="gap-1 p-4">
                  <Text
                    className={`text-caption font-semibold ${
                      current ? "text-accent" : "text-ink-subtle"
                    }`}
                  >
                    {gamesLabel(entry.games)}
                  </Text>
                  <Text
                    className={`text-body ${
                      current ? "text-ink" : "text-ink-muted"
                    }`}
                  >
                    {entry.text}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>
      </View>

      {pokemon.id === 351 && <CastformForms />}

      <BaseStats pokemon={pokemon} />

      <TypeDefenses pokemon={pokemon} />

      <View className="gap-2">
        <SectionTitle>Training</SectionTitle>
        <View className="flex-row gap-2">
          <Figure
            label="Catch chance"
            value={`${(captureChance(pokemon.catchRate) * 100).toFixed(1)}%`}
            note={`Poké Ball at full HP (rate ${pokemon.catchRate})`}
          />
          <Figure label="Gender" note={genderLabel(pokemon.genderRatio)}>
            {female === null ? (
              <View className="my-3 h-2 rounded-full bg-sunken" />
            ) : (
              <View className="my-3 h-2 flex-row gap-0.5 overflow-hidden rounded-full">
                <View className="bg-blue-400" style={{ flex: 1 - female }} />
                <View className="bg-pink-400" style={{ flex: female }} />
              </View>
            )}
          </Figure>
        </View>
        <View className="flex-row gap-2">
          <Figure
            label="Steps to hatch"
            value={(pokemon.eggCycles * STEPS_PER_EGG_CYCLE).toLocaleString(
              "en",
            )}
            note={`Egg group: ${eggGroups}`}
          />
          <Figure
            label="EV yield"
            value={evYield}
            note={`Base friendship ${pokemon.baseFriendship}`}
          />
        </View>
      </View>

      <View className="gap-2">
        <SectionTitle>Abilities</SectionTitle>
        <Card>
          {pokemon.abilities.map((a, i) => (
            <View key={a.id}>
              {i > 0 && <Divider className="ml-4" />}
              <Link
                href={{ pathname: "/ability/[id]", params: { id: a.id } }}
                asChild
              >
                <Pressable className="flex-row items-center gap-3 p-4 active:bg-sunken">
                  <View className="flex-1 gap-0.5">
                    <Text className="text-body font-semibold text-ink">
                      {a.name}
                    </Text>
                    <Text className="text-callout text-ink-muted">
                      {a.description}
                    </Text>
                  </View>
                  <Chevron />
                </Pressable>
              </Link>
            </View>
          ))}
        </Card>
      </View>

      <View className="gap-2">
        <SectionTitle>More</SectionTitle>
        <Card>
          <InfoRow label="Base experience" value={pokemon.baseExperience} />
          <Divider className="ml-4" />
          <InfoRow label="Growth rate" value={titleCase(pokemon.growthRate)} />
          <Divider className="ml-4" />
          <InfoRow
            label="Held in the wild"
            value={
              pokemon.heldItems.length ? (
                <>
                  {pokemon.heldItems.map((h, i) => (
                    <Fragment key={h.id}>
                      {i > 0 && ", "}
                      <ItemLink id={h.id} name={h.name} />
                      {` (${HELD_CHANCE[h.rarity]}%)`}
                    </Fragment>
                  ))}
                </>
              ) : (
                "Nothing"
              )
            }
          />
        </Card>
      </View>
    </View>
  );
}

/** A tile for one computed value. */
function Figure({
  label,
  value,
  note,
  children,
}: {
  label: string;
  value?: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <Card className="flex-1 p-4">
      <Label>{label}</Label>
      {value !== undefined && (
        <Text
          className="mt-1 text-title font-bold tracking-tight text-ink"
          style={TABULAR}
        >
          {value}
        </Text>
      )}
      {children}
      <Text className="mt-0.5 text-caption text-ink-subtle">{note}</Text>
    </Card>
  );
}

const LEVELS = [50, 100] as const;
const LEVEL_OPTIONS = LEVELS.map((l) => ({ value: l, label: `Lv ${l}` }));

function BaseStats({ pokemon }: { pokemon: PokemonDetail }) {
  const [level, setLevel] = useState<(typeof LEVELS)[number]>(50);
  const total = STAT_ROWS.reduce(
    (sum, { stat }) => sum + pokemon.baseStats[stat],
    0,
  );

  return (
    <View className="gap-2">
      <SectionTitle
        action={
          <Segmented
            options={LEVEL_OPTIONS}
            value={level}
            onChange={setLevel}
            small
          />
        }
      >
        Base stats
      </SectionTitle>
      <Card className="gap-3 p-4">
        {STAT_ROWS.map(({ stat, label }) => {
          const base = pokemon.baseStats[stat];
          const { min, max } = statRange(stat, base, level);
          return (
            <View key={stat} className="flex-row items-center gap-3">
              <Text className="w-16 text-callout text-ink-muted">{label}</Text>
              <Text
                className="w-8 text-right text-callout font-bold text-ink"
                style={TABULAR}
              >
                {base}
              </Text>
              <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
                <View
                  className={`h-full rounded-full ${barColour(base)}`}
                  // 255 is the highest base stat a Pokémon can have.
                  style={{ width: `${(base / 255) * 100}%` }}
                />
              </View>
              <Text
                className="w-[68px] text-right text-caption text-ink-subtle"
                style={TABULAR}
              >
                {min}–{max}
              </Text>
            </View>
          );
        })}
        <Divider />
        <View className="flex-row items-center gap-3">
          <Text className="w-16 text-callout text-ink-muted">Total</Text>
          <Text
            className="w-8 text-right text-callout font-bold text-ink"
            style={TABULAR}
          >
            {total}
          </Text>
          <Text className="flex-1 text-right text-caption text-ink-subtle">
            Right: lowest to highest at Lv {level}
          </Text>
        </View>
        <Divider />
        <Link
          href={{
            pathname: "/iv-calc",
            params: { pokemon: pokemon.id, level },
          }}
          asChild
        >
          <Pressable className="flex-row items-center justify-between active:opacity-60">
            <Text className="text-callout font-semibold text-accent">
              Calculate IVs & Hidden Power
            </Text>
            <Chevron />
          </Pressable>
        </Link>
      </Card>
    </View>
  );
}

function TypeDefenses({ pokemon }: { pokemon: PokemonDetail }) {
  const db = useDb();
  const profile = useMemo(
    () =>
      defensiveProfile(
        pokemon.type1,
        pokemon.type2,
        getTypeChart(db),
        pokemon.abilities.map((a) => a.key),
      ),
    [db, pokemon.type1, pokemon.type2, pokemon.abilities],
  );

  const buckets: { label: string; badge: string; types: PokemonType[] }[] = [
    { label: "4× weak", badge: "4×", types: profile.quadWeak },
    { label: "2× weak", badge: "2×", types: profile.weak },
    { label: "½× resists", badge: "½×", types: profile.resist },
    { label: "¼× resists", badge: "¼×", types: profile.quadResist },
    { label: "Immune", badge: "0×", types: profile.immune },
  ].filter((b) => b.types.length > 0);

  return (
    <View className="gap-2">
      <SectionTitle>Type defenses</SectionTitle>
      <Card className="gap-3 p-4">
        {buckets.map((b, i) => (
          <View key={b.label} className="gap-2">
            {i > 0 && <Divider />}
            <View className={i > 0 ? "gap-2 pt-1" : "gap-2"}>
              <Label>{b.label}</Label>
              <View className="flex-row flex-wrap gap-1.5">
                {b.types.map((t) => (
                  <TypeBadge key={t} type={t} small />
                ))}
              </View>
            </View>
          </View>
        ))}
        {profile.abilityNotes.length > 0 && (
          <>
            <Divider />
            <View className="gap-1">
              {profile.abilityNotes.map((n) => (
                <Text
                  key={n.abilityKey}
                  className="text-caption text-ink-muted"
                >
                  {n.guaranteed
                    ? `${n.label} (included above).`
                    : `If ${n.label}.`}
                </Text>
              ))}
            </View>
          </>
        )}
      </Card>
    </View>
  );
}

function barColour(base: number): string {
  if (base < 50) return "bg-red-400";
  if (base < 80) return "bg-orange-400";
  if (base < 100) return "bg-yellow-400";
  if (base < 120) return "bg-lime-500";
  return "bg-emerald-500";
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View className="flex-row items-baseline gap-4 px-4 py-3">
      <Text className="text-body text-ink-muted">{label}</Text>
      <Text className="flex-1 text-right text-body font-semibold text-ink">
        {value}
      </Text>
    </View>
  );
}

const CASTFORM_FORMS: {
  form: CastformForm;
  label: string;
  weather: string;
  type: PokemonType;
}[] = [
  { form: "normal", label: "Normal", weather: "Clear", type: "normal" },
  { form: "sunny", label: "Sunny", weather: "Harsh sun", type: "fire" },
  { form: "rainy", label: "Rainy", weather: "Rain", type: "water" },
  { form: "snowy", label: "Snowy", weather: "Hail", type: "ice" },
];

function CastformForms() {
  return (
    <View className="gap-2">
      <SectionTitle>Forecast forms</SectionTitle>
      <Card className="flex-row justify-between px-2 py-3">
        {CASTFORM_FORMS.map((f) => (
          <View key={f.form} className="flex-1 items-center gap-1">
            <Sprite id={351} size={64} castformForm={f.form} />
            <View className="flex-row items-center gap-1">
              <TypeDot type={f.type} size={14} />
              <Text className="text-caption font-semibold text-ink">
                {f.label}
              </Text>
            </View>
            <Text className="text-micro text-ink-subtle">{f.weather}</Text>
          </View>
        ))}
      </Card>
    </View>
  );
}
