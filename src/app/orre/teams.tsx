import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { TeamCard } from "@/components/orre/team-card";
import { Pills, SectionTitle, Segmented } from "@/components/ui";
import { useDb } from "@/db";
import { listOrreTeams } from "@/db/orre-queries";
import {
  bossSections,
  MT_BATTLE_AREAS,
  mtBattleArea,
  SECTION_NOTES,
  SECTION_TITLES,
  teamsSource,
} from "@/lib/orre-teams";
import { ORRE_GAME_NAMES } from "@/lib/shadow";

type PageView = "bosses" | "mt-battle";
const VIEW_OPTIONS: { value: PageView; label: string }[] = [
  { value: "bosses", label: "Bosses" },
  { value: "mt-battle", label: "Mt. Battle" },
];

/** The bosses and Mt. Battle's hundred trainers of Colosseum or XD. */
export default function OrreTeamsScreen() {
  const params = useLocalSearchParams<{ game?: string }>();
  const game = params.game === "xd" ? "xd" : "colosseum";
  const db = useDb();
  const teams = useMemo(() => listOrreTeams(db, game), [db, game]);
  const [view, setView] = useState<PageView>("bosses");
  const [area, setArea] = useState(1);

  return (
    <ScrollView contentContainerClassName="gap-3 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: ORRE_GAME_NAMES[game] }} />
      <Segmented options={VIEW_OPTIONS} value={view} onChange={setView} fill />

      {view === "bosses" ? (
        bossSections(teams).map(({ section, battles }) => (
          <View key={section} className="gap-3 pt-2">
            <View className="gap-1">
              <SectionTitle>{SECTION_TITLES[section]}</SectionTitle>
              {SECTION_NOTES[section] && (
                <Text className="px-1 text-callout text-ink-muted">
                  {SECTION_NOTES[section]}
                </Text>
              )}
            </View>
            {battles.map((battle) => (
              <TeamCard
                key={battle[0]!.id}
                teams={battle}
                detail={battle[0]!.place ?? ""}
              />
            ))}
          </View>
        ))
      ) : (
        <>
          <Text className="px-1 text-callout text-ink-muted">
            A hundred battles in ten areas. An Area Leader waits at the end of
            each, and the last battle is against the Mt. Btlmaster.
          </Text>
          <Pills
            options={MT_BATTLE_AREAS.map((n) => ({
              value: n,
              label: `Area ${n}`,
            }))}
            value={area}
            onChange={setArea}
          />
          {mtBattleArea(teams, area).map((t) => (
            <TeamCard key={t.id} teams={[t]} detail={`Battle ${t.battle}`} />
          ))}
        </>
      )}

      <Text className="px-1 pt-3 text-caption text-ink-subtle">
        {teamsSource(game, ORRE_GAME_NAMES[game])}
      </Text>
    </ScrollView>
  );
}
