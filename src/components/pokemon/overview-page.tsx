import { useEffect, useState, type ReactNode } from "react";
import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { ScalePressable } from "@/components/motion";

import {
  Card,
  Divider,
  Label,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { GenderIcon, PokedexIcon, PokemonEggIcon } from "@/components/icons";
import { ItemIcon } from "@/components/item-icon";
import { PokeballIcon } from "@/components/pokeball-mark";
import { ItemLink } from "@/components/reference/item-link";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import type { PokedexEntry, PokemonDetail } from "@/db/queries";
import type { Game, PokemonType, Stat } from "@/db/schema";
import type { CastformForm } from "@/generated/sprites";
import { captureChance } from "@/lib/catch-rate";
import { GAME_INFO, gamesLabel } from "@/lib/games";
import { HELD_CHANCE } from "@/lib/reference-labels";
import {
  femaleShare,
  formatHeight,
  formatWeight,
  genderLabel,
  titleCase,
} from "@/lib/pokemon-format";
import { DISPLAY_STATS, STAT_NAME } from "@/lib/stat-labels";
import { statRange } from "@/lib/stats";
import { useDexTracker } from "@/state/dex-tracker";
import { mix } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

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

export type DeoxysForm = "normal" | "attack" | "defense" | "speed";

/** The Overview tab: abilities, base stats, tracking, Pokédex text, and formulas. */
export function OverviewPage({
  pokemon,
  entries,
  game,
  castformForm = "normal",
  onSelectCastformForm,
  deoxysForm = "normal",
  onSelectDeoxysForm,
}: {
  pokemon: PokemonDetail;
  entries: PokedexEntry[];
  game: Game;
  castformForm?: CastformForm;
  onSelectCastformForm?: (form: CastformForm) => void;
  deoxysForm?: DeoxysForm;
  onSelectDeoxysForm?: (form: DeoxysForm) => void;
}) {
  const colors = useColors();
  const palette = usePalette();
  const abilityBg = mix(palette.accent, palette.surface, 0.12);
  const abilityBorder = mix(palette.accent, palette.line, 0.35);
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
    <View className="gap-4 px-4 pb-12 pt-3.5">
      <View className="gap-1.5">
        <SectionTitle>
          {pokemon.abilities.length > 1 ? "Abilities" : "Ability"}
        </SectionTitle>
        <View className="flex-row gap-2">
          {pokemon.abilities.map((a) => (
            <Link
              key={a.id}
              href={{ pathname: "/ability/[id]", params: { id: a.id } }}
              asChild
            >
              <ScalePressable
                scaleTo={0.96}
                containerStyle={{ flex: 1 }}
                className="items-center justify-center rounded-tile px-3.5 py-2.5 active:opacity-75"
                style={{
                  backgroundColor: abilityBg,
                  borderWidth: 1,
                  borderColor: abilityBorder,
                }}
              >
                <Text
                  className="text-body font-bold text-ink"
                  numberOfLines={1}
                >
                  {a.name}
                </Text>
              </ScalePressable>
            </Link>
          ))}
        </View>
      </View>

      {pokemon.id === 351 && (
        <CastformForms
          selected={castformForm}
          onSelect={onSelectCastformForm}
        />
      )}

      {pokemon.id === 386 && (
        <DeoxysForms selected={deoxysForm} onSelect={onSelectDeoxysForm} />
      )}

      <BaseStats pokemon={pokemon} />

      <Card className="flex-row items-center gap-2 p-3">
        <ScalePressable
          scaleTo={0.96}
          containerStyle={{ flex: 1 }}
          onPress={() => toggleCaught(game, pokemon.id)}
          role="checkbox"
          aria-checked={caught}
          className={`flex-row items-center justify-center gap-1.5 rounded-tile py-2.5 active:opacity-75 ${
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
        </ScalePressable>

        <ScalePressable
          scaleTo={0.96}
          containerStyle={{ flex: 1 }}
          onPress={() => toggleShiny(game, pokemon.id)}
          role="checkbox"
          aria-checked={shiny}
          className="flex-row items-center justify-center gap-1.5 rounded-tile py-2.5 active:opacity-75"
          style={{ backgroundColor: shiny ? "#E2B33C" : colors.sunken }}
        >
          <SymbolView
            name={{
              ios: "sparkles",
              android: "auto_awesome",
              web: "auto_awesome",
            }}
            tintColor={shiny ? "#181C26" : colors["ink-muted"]}
            size={16}
          />
          <Text
            className="text-callout font-semibold"
            style={{ color: shiny ? "#181C26" : colors.ink }}
          >
            {shiny ? "Shiny caught" : "Mark shiny"}
          </Text>
        </ScalePressable>
      </Card>

      <View className="gap-2">
        <SectionTitle
          icon={<PokedexIcon size={18} color={colors.accent} />}
        >
          Pokédex entry
        </SectionTitle>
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

      <View className="gap-2">
        <SectionTitle
          icon={
            <SymbolView
              name={{
                ios: "list.bullet.clipboard",
                android: "assignment",
                web: "assignment",
              }}
              tintColor={colors.accent}
              size={18}
            />
          }
        >
          Details
        </SectionTitle>
        <View className="flex-row gap-2">
          <Figure
            label="Catch chance"
            icon={<PokeballIcon size={14} color={colors["ink-subtle"]} />}
            value={`${(captureChance(pokemon.catchRate) * 100).toFixed(1)}%`}
            note={`Poké Ball at full HP (rate ${pokemon.catchRate})`}
          />
          <Figure
            label="Gender"
            icon={<GenderIcon size={15} color={colors["ink-subtle"]} />}
            note={genderLabel(pokemon.genderRatio)}
          >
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
            icon={<PokemonEggIcon size={14} color={colors["ink-subtle"]} />}
            value={(pokemon.eggCycles * STEPS_PER_EGG_CYCLE).toLocaleString(
              "en",
            )}
            note={`Egg group: ${eggGroups}`}
          />
          <Figure
            label="EV yield"
            icon={
              <SymbolView
                name={{
                  ios: "arrow.up.right",
                  android: "trending_up",
                  web: "trending_up",
                }}
                tintColor={colors["ink-subtle"]}
                size={14}
              />
            }
            value={evYield}
            note={`Base friendship ${pokemon.baseFriendship}`}
          />
        </View>
      </View>

      <View className="gap-2">
        <SectionTitle
          icon={
            <SymbolView
              name={{ ios: "info.circle", android: "info", web: "info" }}
              tintColor={colors.accent}
              size={18}
            />
          }
        >
          More
        </SectionTitle>
        <Card>
          <InfoRow
            icon={
              <SymbolView
                name={{
                  ios: "ruler",
                  android: "straighten",
                  web: "straighten",
                }}
                tintColor={colors["ink-subtle"]}
                size={16}
              />
            }
            label="Height"
            value={formatHeight(pokemon.heightDm)}
          />
          <Divider className="ml-4" />
          <InfoRow
            icon={
              <SymbolView
                name={{
                  ios: "scalemass",
                  android: "scale",
                  web: "scale",
                }}
                tintColor={colors["ink-subtle"]}
                size={16}
              />
            }
            label="Weight"
            value={formatWeight(pokemon.weightHg)}
          />
          <Divider className="ml-4" />
          <InfoRow
            icon={
              <SymbolView
                name={{
                  ios: "star.circle",
                  android: "stars",
                  web: "stars",
                }}
                tintColor={colors["ink-subtle"]}
                size={16}
              />
            }
            label="Base experience"
            value={pokemon.baseExperience}
          />
          <Divider className="ml-4" />
          <InfoRow
            icon={
              <SymbolView
                name={{
                  ios: "chart.line.uptrend.xyaxis",
                  android: "show_chart",
                  web: "show_chart",
                }}
                tintColor={colors["ink-subtle"]}
                size={16}
              />
            }
            label="Growth rate"
            value={titleCase(pokemon.growthRate)}
          />
          <Divider className="ml-4" />
          {pokemon.heldItems.length ? (
            <View className="flex-row items-center justify-between gap-4 px-4 py-3">
              <View className="flex-row items-center gap-2">
                <SymbolView
                  name={{
                    ios: "bag",
                    android: "backpack",
                    web: "backpack",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={16}
                />
                <Text className="text-body text-ink-muted">
                  Held in the wild
                </Text>
              </View>
              <View className="flex-1 flex-row flex-wrap items-center justify-end gap-x-2.5 gap-y-1">
                {pokemon.heldItems.map((h) => (
                  <View
                    key={`${h.id}-${h.rarity}`}
                    className="flex-row items-center gap-1"
                  >
                    <ItemIcon id={h.id} size={20} />
                    <Text className="text-body font-semibold text-ink">
                      <ItemLink id={h.id} name={h.name} />
                      {` (${HELD_CHANCE[h.rarity]}%)`}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <InfoRow
              icon={
                <SymbolView
                  name={{
                    ios: "bag",
                    android: "backpack",
                    web: "backpack",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={16}
                />
              }
              label="Held in the wild"
              value="Nothing"
            />
          )}
        </Card>
      </View>
    </View>
  );
}

/** A tile for one computed value. */
function Figure({
  label,
  icon,
  value,
  note,
  children,
}: {
  label: string;
  icon?: ReactNode;
  value?: string;
  note: string;
  children?: ReactNode;
}) {
  return (
    <Card className="flex-1 p-4">
      <View className="flex-row items-center gap-1.5">
        {icon}
        <Label>{label}</Label>
      </View>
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
  const colors = useColors();
  const [level, setLevel] = useState<(typeof LEVELS)[number]>(50);
  const total = STAT_ROWS.reduce(
    (sum, { stat }) => sum + pokemon.baseStats[stat],
    0,
  );

  return (
    <View className="gap-1.5">
      <SectionTitle
        icon={
          <SymbolView
            name={{
              ios: "chart.bar.fill",
              android: "bar_chart",
              web: "bar_chart",
            }}
            tintColor={colors.accent}
            size={18}
          />
        }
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
      <Card className="gap-2 p-3.5">
        {STAT_ROWS.map(({ stat, label }, index) => {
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
              <AnimatedStatBar base={base} index={index} />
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
      </Card>
    </View>
  );
}

function AnimatedStatBar({ base, index }: { base: number; index: number }) {
  // 255 is the highest base stat a Pokémon can have.
  const target = (base / 255) * 100;
  const pct = useSharedValue(0);

  useEffect(() => {
    pct.set(
      withDelay(
        index * 35,
        withTiming(target, {
          duration: 380,
          easing: Easing.out(Easing.cubic),
        }),
      ),
    );
  }, [index, pct, target]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${pct.get()}%`,
  }));

  return (
    <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-sunken">
      <Animated.View
        style={[
          {
            height: "100%",
            borderRadius: 999,
            backgroundColor: barColorHex(base),
          },
          fillStyle,
        ]}
      />
    </View>
  );
}

function barColorHex(base: number): string {
  if (base < 50) return "#f87171";
  if (base < 80) return "#fb923c";
  if (base < 100) return "#facc15";
  if (base < 120) return "#84cc16";
  return "#10b981";
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-4 px-4 py-3">
      <View className="flex-row items-center gap-2">
        {icon}
        <Text className="text-body text-ink-muted">{label}</Text>
      </View>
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

function CastformForms({
  selected,
  onSelect,
}: {
  selected: CastformForm;
  onSelect?: (form: CastformForm) => void;
}) {
  const colors = useColors();
  return (
    <View className="gap-2">
      <SectionTitle>Forecast forms</SectionTitle>
      <Card className="flex-row gap-1.5 p-2">
        {CASTFORM_FORMS.map((f) => {
          const active = f.form === selected;
          return (
            <Pressable
              key={f.form}
              onPress={() => onSelect?.(f.form)}
              role="radio"
              aria-checked={active}
              className={`items-center gap-1 rounded-tile py-2 active:opacity-75 ${
                active ? "bg-accent/15" : ""
              }`}
              style={{
                flex: 1,
                flexBasis: 0,
                borderWidth: active ? 1.5 : 0,
                borderColor: active ? colors.accent : "transparent",
              }}
            >
              <Sprite id={351} size={56} castformForm={f.form} />
              <View className="flex-row items-center gap-1">
                <TypeDot type={f.type} size={13} />
                <Text
                  className={`text-caption font-semibold ${
                    active ? "text-accent" : "text-ink"
                  }`}
                  numberOfLines={1}
                >
                  {f.label}
                </Text>
              </View>
              <Text className="text-micro text-ink-subtle" numberOfLines={1}>
                {f.weather}
              </Text>
            </Pressable>
          );
        })}
      </Card>
    </View>
  );
}

const DEOXYS_FORMS: {
  form: DeoxysForm;
  label: string;
  games: string;
  spriteGame: Game;
}[] = [
  { form: "normal", label: "Normal", games: "R / S", spriteGame: "ruby" },
  { form: "attack", label: "Attack", games: "FR", spriteGame: "firered" },
  { form: "defense", label: "Defense", games: "LG", spriteGame: "leafgreen" },
  { form: "speed", label: "Speed", games: "E", spriteGame: "emerald" },
];

function DeoxysForms({
  selected,
  onSelect,
}: {
  selected: DeoxysForm;
  onSelect?: (form: DeoxysForm) => void;
}) {
  const colors = useColors();
  return (
    <View className="gap-2">
      <SectionTitle>Formes</SectionTitle>
      <Card className="flex-row gap-1.5 p-2">
        {DEOXYS_FORMS.map((f) => {
          const active = f.form === selected;
          return (
            <Pressable
              key={f.form}
              onPress={() => onSelect?.(f.form)}
              role="radio"
              aria-checked={active}
              className={`items-center gap-1 rounded-tile py-2 active:opacity-75 ${
                active ? "bg-accent/15" : ""
              }`}
              style={{
                flex: 1,
                flexBasis: 0,
                borderWidth: active ? 1.5 : 0,
                borderColor: active ? colors.accent : "transparent",
              }}
            >
              <Sprite id={386} size={56} game={f.spriteGame} />
              <Text
                className={`text-caption font-semibold ${
                  active ? "text-accent" : "text-ink"
                }`}
                numberOfLines={1}
              >
                {f.label}
              </Text>
              <Text className="text-micro text-ink-subtle" numberOfLines={1}>
                {f.games}
              </Text>
            </Pressable>
          );
        })}
      </Card>
    </View>
  );
}
