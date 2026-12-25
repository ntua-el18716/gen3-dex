import { Link, Stack } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, SectionList, Text, View } from "react-native";

import { StatusButton } from "@/components/orre/status-button";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  SearchField,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import type { OrreGame } from "@/db/schema";
import { listShadowPokemon, type ShadowListItem } from "@/db/shadow-queries";
import { readPreference, writePreference } from "@/lib/preferences";
import {
  groupByFirstPlace,
  matchesShadow,
  ORRE_GAME_NAMES,
} from "@/lib/shadow";
import {
  shadowProgress,
  shadowStatus,
  type ShadowFilter,
  type ShadowStatus,
} from "@/lib/shadow-tracker";
import { useShadowTracker } from "@/state/shadow-tracker";

const GAME_KEY = "orre.game";
const GAME_OPTIONS: { value: OrreGame; label: string }[] = [
  { value: "colosseum", label: "Colosseum" },
  { value: "xd", label: "XD" },
];
const FILTER_OPTIONS: { value: ShadowFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "missing", label: "Missing" },
  { value: "snagged", label: "To purify" },
  { value: "purified", label: "Purified" },
];

/** The Shadow Pokémon of Colosseum or XD, grouped by where each is first met. */
export default function ShadowPokemonScreen() {
  const db = useDb();
  const [query, setQuery] = useState("");
  const [game, setGame] = useState<OrreGame>(() =>
    readPreference(GAME_KEY) === "xd" ? "xd" : "colosseum",
  );
  const chooseGame = (next: OrreGame) => {
    setGame(next);
    writePreference(GAME_KEY, next);
  };
  const all = useMemo(() => listShadowPokemon(db, game), [db, game]);
  const { state: tracker, setStatus } = useShadowTracker();
  const [filter, setFilter] = useState<ShadowFilter>("all");
  const sections = useMemo(
    () =>
      groupByFirstPlace(
        all.filter(
          (s) =>
            matchesShadow(s, query) &&
            (filter === "all" ||
              shadowStatus(tracker, game, s.pokemonId) === filter),
        ),
      ),
    [all, filter, game, query, tracker],
  );
  const progress = shadowProgress(
    tracker,
    game,
    all.map((s) => s.pokemonId),
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(s) => String(s.id)}
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={16}
      ListHeaderComponent={
        <View className="gap-3 pt-2">
          <Stack.Screen options={{ title: "Shadow Pokémon" }} />
          <Segmented
            options={GAME_OPTIONS}
            value={game}
            onChange={chooseGame}
            fill
          />
          <Text className="px-1 text-callout text-ink-muted">
            The {all.length} Pokémon to snag and purify in{" "}
            {ORRE_GAME_NAMES[game]}, by the first place you meet them.
          </Text>
          <Progress {...progress} />
          <GameLinks game={game} />
          <Segmented
            options={FILTER_OPTIONS}
            value={filter}
            onChange={setFilter}
            fill
            small
          />
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Pokémon, trainer or place"
            clearable
          />
        </View>
      }
      ListEmptyComponent={
        <Text className="px-1 pt-6 text-body text-ink-muted">
          {query.trim()
            ? `No Shadow Pokémon here matches “${query.trim()}”.`
            : EMPTY_TEXT[filter]}
        </Text>
      }
      ListFooterComponent={
        <Text className="px-1 pt-6 text-caption text-ink-subtle">
          Data from the US version of {ORRE_GAME_NAMES[game]}; other versions
          may differ. Places from Bulbapedia.
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <View className="pb-2 pt-5">
          <SectionTitle>{section.title}</SectionTitle>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <ShadowRow
          shadow={item}
          status={shadowStatus(tracker, game, item.pokemonId)}
          onStatus={(s) => setStatus(game, item.pokemonId, s)}
          first={index === 0}
          last={index === section.data.length - 1}
        />
      )}
    />
  );
}

const TEAMS_LINK = {
  title: "Bosses and Mt. Battle",
  note: "Their full teams",
};
const XD_LINKS = [
  {
    href: "/orre/chamber",
    title: "Purify Chamber",
    note: "Plan the nine Sets",
  },
  {
    href: "/orre/spots",
    title: "Poké Spots",
    note: "Wild Pokémon and Duking’s trades",
  },
] as const;

function GameLinks({ game }: { game: OrreGame }) {
  const links = [
    { ...TEAMS_LINK, href: `/orre/teams?game=${game}` as const },
    ...(game === "xd" ? XD_LINKS : []),
  ];
  return (
    <Card>
      {links.map((l, i) => (
        <View key={l.href}>
          {i > 0 && <Divider className="mx-4" />}
          <Link href={l.href} asChild>
            <Pressable className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken">
              <View className="flex-1 gap-0.5">
                <Text className="text-body font-semibold text-ink">
                  {l.title}
                </Text>
                <Text className="text-caption text-ink-subtle">{l.note}</Text>
              </View>
              <Chevron />
            </Pressable>
          </Link>
        </View>
      ))}
    </Card>
  );
}

const EMPTY_TEXT: Record<ShadowFilter, string> = {
  all: "",
  missing: "You’ve caught them all.",
  snagged: "Nothing left to purify among the ones you’ve snagged.",
  purified: "None purified yet. Tap a circle twice to mark one.",
};

/** A bar of the ones caught, the purified part in full colour. */
function Progress({
  total,
  caught,
  purified,
}: {
  total: number;
  caught: number;
  purified: number;
}) {
  return (
    <View className="gap-1.5 px-1">
      <View className="h-2.5 flex-row overflow-hidden rounded-full bg-sunken">
        <View
          className="bg-accent"
          style={{ width: `${(purified / total) * 100}%` }}
        />
        <View
          className="bg-accent/40"
          style={{ width: `${((caught - purified) / total) * 100}%` }}
        />
      </View>
      <Text className="text-caption text-ink-muted" style={TABULAR}>
        {caught} of {total} snagged · {purified} purified
      </Text>
    </View>
  );
}

function ShadowRow({
  shadow,
  status,
  onStatus,
  first,
  last,
}: {
  shadow: ShadowListItem;
  status: ShadowStatus;
  onStatus: (next: ShadowStatus) => void;
  first: boolean;
  last: boolean;
}) {
  return (
    <View
      className={`flex-row items-center gap-1 bg-surface pl-3 ${
        first ? "rounded-t-card pt-1" : ""
      } ${last ? "rounded-b-card pb-1" : "border-b border-line"}`}
    >
      <StatusButton name={shadow.name} status={status} onChange={onStatus} />
      <Link
        href={{ pathname: "/orre/[id]", params: { id: shadow.id } }}
        asChild
      >
        <Pressable className="flex-1 flex-row items-center gap-3 py-1.5 pl-1 pr-4 active:opacity-60">
          <Sprite id={shadow.pokemonId} size={48} game="emerald" />
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-1.5">
              <Text
                className="shrink text-body font-semibold text-ink"
                numberOfLines={1}
              >
                {shadow.name}
              </Text>
              <TypeDot type={shadow.type1} size={16} />
              {shadow.type2 && <TypeDot type={shadow.type2} size={16} />}
            </View>
            <Text className="text-caption text-ink-subtle" numberOfLines={1}>
              {shadow.battleLevel === null && "Gift from "}
              {shadow.trainerClass} {shadow.trainerName}
            </Text>
          </View>
          <Text
            className="text-callout font-semibold text-ink-muted"
            style={TABULAR}
          >
            Lv {shadow.level}
          </Text>
          <Chevron />
        </Pressable>
      </Link>
    </View>
  );
}
