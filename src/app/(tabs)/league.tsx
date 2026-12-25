import { Link, useLocalSearchParams } from "expo-router";
import { SymbolView, type AndroidSymbol, type SFSymbol } from "expo-symbols";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { TrainerCard } from "@/components/league/trainer-card";
import { ScreenHeader } from "@/components/screen-header";
import { Sprite } from "@/components/sprite";
import { TeamsShortcut } from "@/components/teams/teams-shortcut";
import { Divider, Label, SectionTitle, Segmented } from "@/components/ui";
import { useDb } from "@/db";
import {
  getTrainerTeams,
  pickForStarter,
  type TrainerTeam,
} from "@/db/league-queries";
import type { Game } from "@/db/schema";
import { GAME_INFO } from "@/lib/games";
import {
  leagueFor,
  REGION,
  STARTERS,
  type LeagueSection,
  type Region,
} from "@/lib/league";
import { readPreference, writePreference } from "@/lib/preferences";
import { useCurrentGame } from "@/state/current-game";
import { useGameCube } from "@/state/gamecube";
import { useColors } from "@/theme/theme";

type LeagueTab = "gyms" | "elite" | "bosses" | "rivals" | "tools";

const LEAGUE_TABS: { value: LeagueTab; label: string }[] = [
  { value: "gyms", label: "Gyms" },
  { value: "elite", label: "Elite 4" },
  { value: "bosses", label: "Bosses" },
  { value: "rivals", label: "Rivals" },
  { value: "tools", label: "Tools" },
];

const SECTION_ICON: Record<
  LeagueSection["kind"],
  { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol }
> = {
  gym: { ios: "shield.fill", android: "shield", web: "shield" },
  elite: { ios: "star.fill", android: "star", web: "star" },
  champion: {
    ios: "crown.fill",
    android: "workspace_premium",
    web: "workspace_premium",
  },
  boss: { ios: "flame.fill", android: "whatshot", web: "whatshot" },
  rival: { ios: "person.2.fill", android: "groups", web: "groups" },
};

function tabForKind(kind: LeagueSection["kind"]): LeagueTab {
  switch (kind) {
    case "gym":
      return "gyms";
    case "elite":
    case "champion":
      return "elite";
    case "boss":
      return "bosses";
    case "rival":
      return "rivals";
  }
}

function findBossTab(
  sections: LeagueSection[],
  boss: string | undefined,
): LeagueTab | null {
  if (!boss) return null;
  for (const s of sections) {
    for (const tr of s.trainers) {
      if (tr.variants.some((v) => v.keys.includes(boss))) {
        return tabForKind(s.kind);
      }
    }
  }
  return null;
}

const leagueTeamsCache = new WeakMap<
  ReturnType<typeof useDb>,
  Map<Game, Map<string, TrainerTeam>>
>();

function getCachedLeagueTeams(
  db: ReturnType<typeof useDb>,
  game: Game,
  keys: string[],
): Map<string, TrainerTeam> {
  let byGame = leagueTeamsCache.get(db);
  if (!byGame) {
    byGame = new Map();
    leagueTeamsCache.set(db, byGame);
  }
  const existing = byGame.get(game);
  if (existing) return existing;
  const loaded = getTrainerTeams(db, game, keys);
  byGame.set(game, loaded);
  return loaded;
}

/** Your starter decides your rival's team; remembered per region. */
function useStarter(region: Region) {
  const key = `starter.${region}`;
  const [starters, setStarters] = useState<Record<Region, number>>(() => ({
    hoenn: Number(readPreference("starter.hoenn")) || STARTERS.hoenn[0]!,
    kanto: Number(readPreference("starter.kanto")) || STARTERS.kanto[0]!,
  }));
  const setStarter = (id: number) => {
    setStarters((s) => ({ ...s, [region]: id }));
    writePreference(key, String(id));
  };
  return [starters[region], setStarter] as const;
}

/** Gym Leaders, Elite Four, Champion and rivals of the current game. */
export default function LeagueScreen() {
  const db = useDb();
  const colors = useColors();
  const { game } = useCurrentGame();
  const deferredGame = useDeferredValue(game);
  const { boss, t } = useLocalSearchParams<{ boss?: string; t?: string }>();
  const region = REGION[deferredGame];
  const [starter, setStarter] = useStarter(region);
  const [tabOverride, setTabOverride] = useState<{
    tab: LeagueTab;
    forToken: string | null;
  }>({ tab: "gyms", forToken: null });

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const contentOffsetY = useRef(0);
  const sectionY = useRef(new Map<string, number>());
  const cardY = useRef(new Map<string, { section: string; y: number }>());
  const pendingScrollToken = useRef<string | null>(null);

  const sections = useMemo(() => leagueFor(deferredGame), [deferredGame]);
  const teams = useMemo(
    () =>
      getCachedLeagueTeams(
        db,
        deferredGame,
        sections.flatMap((s) =>
          s.trainers.flatMap((tr) => tr.variants.flatMap((v) => v.keys)),
        ),
      ),
    [db, deferredGame, sections],
  );
  const pick = (keys: string[]) =>
    pickForStarter(
      keys.map((k) => teams.get(k)).filter((tr) => tr !== undefined),
      starter,
    );

  const scrollToken = boss ? `${deferredGame}:${boss}:${t ?? ""}` : null;
  const bossTab = findBossTab(sections, boss);
  const activeTab =
    bossTab && tabOverride.forToken !== scrollToken ? bossTab : tabOverride.tab;

  const tryScrollToBoss = useCallback((bossKey: string, token: string) => {
    if (pendingScrollToken.current !== token) return;
    const entry = cardY.current.get(bossKey);
    if (!entry) return;
    const secY = sectionY.current.get(entry.section);
    if (secY === undefined) return;
    const targetY = Math.max(0, contentOffsetY.current + secY + entry.y - 16);
    pendingScrollToken.current = null;
    scrollRef.current?.scrollTo({ y: targetY, animated: true });
  }, []);

  useEffect(() => {
    if (!boss || !scrollToken) return;
    pendingScrollToken.current = scrollToken;
    const frame = requestAnimationFrame(() =>
      tryScrollToBoss(boss, scrollToken),
    );
    return () => cancelAnimationFrame(frame);
  }, [boss, scrollToken, tryScrollToBoss]);

  const visibleSections = sections.filter(
    (s) => tabForKind(s.kind) === activeTab,
  );

  const handleSelectTab = (next: LeagueTab) => {
    setTabOverride({ tab: next, forToken: scrollToken });
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  return (
    <ScrollView ref={scrollRef} contentContainerClassName="pb-10">
      <ScreenHeader
        title="League"
        subtitle={`Every team you face in ${GAME_INFO[game].name}`}
      >
        <GamePicker />
        <Segmented
          options={LEAGUE_TABS}
          value={activeTab}
          onChange={handleSelectTab}
          fill
        />
      </ScreenHeader>
      <View
        className="gap-7 px-4 pt-2"
        onLayout={(e) => {
          contentOffsetY.current = e.nativeEvent.layout.y;
          if (boss && scrollToken) tryScrollToBoss(boss, scrollToken);
        }}
      >
        {activeTab === "tools" ? (
          <View className="gap-4">
            <TeamsShortcut purpose="walkthrough" game={deferredGame} />
            <PlacesLink />
            <GameCubeLink />
          </View>
        ) : (
          visibleSections.map((section) => (
            <View
              key={section.title}
              className="gap-2"
              onLayout={(e) => {
                sectionY.current.set(section.title, e.nativeEvent.layout.y);
                if (boss && scrollToken) tryScrollToBoss(boss, scrollToken);
              }}
            >
              <SectionTitle
                icon={
                  <SymbolView
                    name={SECTION_ICON[section.kind]}
                    tintColor={
                      section.kind === "champion" ? "#E2B33C" : colors.accent
                    }
                    size={18}
                  />
                }
                action={
                  (section.kind === "rival" ||
                    (section.kind === "champion" && region === "kanto")) && (
                    <StarterPicker
                      region={region}
                      value={starter}
                      onChange={setStarter}
                    />
                  )
                }
              >
                {section.title}
              </SectionTitle>
              {section.trainers.map((entry, i) => {
                const allKeys = entry.variants.flatMap((v) => v.keys);
                const primaryKey = entry.variants[0]?.keys[0] ?? "";
                const isTarget = Boolean(boss && allKeys.includes(boss));
                return (
                  <View
                    key={`${deferredGame}-${section.title}-${i}-${isTarget ? (t ?? "hit") : ""}`}
                    onLayout={(e) => {
                      const y = e.nativeEvent.layout.y;
                      for (const k of allKeys) {
                        cardY.current.set(k, { section: section.title, y });
                      }
                      if (isTarget && boss && scrollToken) {
                        tryScrollToBoss(boss, scrollToken);
                      }
                    }}
                  >
                    <TrainerCard
                      entry={entry}
                      kind={section.kind}
                      pick={pick}
                      initialOpen={isTarget}
                      highlighted={isTarget}
                      key={primaryKey}
                    />
                  </View>
                );
              })}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function StarterPicker({
  region,
  value,
  onChange,
}: {
  region: Region;
  value: number;
  onChange: (id: number) => void;
}) {
  return (
    <View className="flex-row items-center gap-1.5">
      <Label className="mr-1">Your starter</Label>
      {STARTERS[region].map((id) => {
        const on = id === value;
        return (
          <Pressable
            key={id}
            onPress={() => onChange(id)}
            role="radio"
            aria-checked={on}
            className={`h-10 w-10 items-center justify-center rounded-full border-2 active:opacity-60 ${
              on ? "border-accent bg-surface" : "border-transparent bg-sunken"
            }`}
          >
            <Sprite id={id} size={36} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Opens the Town Map and the list of places with their wild Pokémon. */
function PlacesLink() {
  return (
    <View className="overflow-hidden rounded-card bg-surface">
      <LinkRow
        href="/map"
        icon={{ ios: "map", android: "map", web: "map" }}
        title="Town Map"
        subtitle="Tap an area to see its Pokémon"
      />
      <Divider className="ml-[68px]" />
      <LinkRow
        href="/places"
        icon={{ ios: "list.bullet", android: "list", web: "list" }}
        title="Wild Pokémon by place"
        subtitle="Routes, caves and towns, with levels and rates"
      />
      <Divider className="ml-[68px]" />
      <LinkRow
        href="/ev-spots"
        icon={{ ios: "bolt.fill", android: "bolt", web: "bolt" }}
        title="EV training spots"
        subtitle="Best routes and water spots per stat"
      />
      <Divider className="ml-[68px]" />
      <LinkRow
        href="/iv-calc"
        icon={{ ios: "slider.horizontal.3", android: "tune", web: "tune" }}
        title="IV & Hidden Power"
        subtitle="Narrow IV ranges across levels and check Hidden Power"
      />
    </View>
  );
}

/** Opens the GameCube pages, when they're turned on in Settings. */
function GameCubeLink() {
  const { showGameCube } = useGameCube();
  if (!showGameCube) return null;
  return (
    <View className="overflow-hidden rounded-card bg-surface">
      <LinkRow
        href="/orre"
        icon={{
          ios: "gamecontroller.fill",
          android: "sports_esports",
          web: "sports_esports",
        }}
        title="Shadow Pokémon"
        subtitle="Pokémon Colosseum and XD: tracker, snag chances and purifying"
      />
    </View>
  );
}

function LinkRow({
  href,
  icon,
  title,
  subtitle,
}: {
  href: "/map" | "/places" | "/ev-spots" | "/iv-calc" | "/orre";
  icon: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
  title: string;
  subtitle: string;
}) {
  const colors = useColors();
  return (
    <Link href={href} asChild>
      <Pressable
        android_ripple={{ color: colors.sunken }}
        className="flex-row items-center gap-3 px-4 py-3.5 active:bg-sunken"
      >
        <View className="h-10 w-10 items-center justify-center rounded-tile bg-accent">
          <SymbolView name={icon} tintColor={colors["on-accent"]} size={22} />
        </View>
        <View className="flex-1">
          <Text className="text-body font-semibold text-ink">{title}</Text>
          <Text className="text-caption text-ink-muted">{subtitle}</Text>
        </View>
        <SymbolView
          name={{
            ios: "chevron.right",
            android: "chevron_right",
            web: "chevron_right",
          }}
          tintColor={colors["ink-subtle"]}
          size={18}
        />
      </Pressable>
    </Link>
  );
}
