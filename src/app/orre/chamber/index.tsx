import { Link, Stack } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useChamber } from "@/components/orre/use-chamber";
import { Sprite } from "@/components/sprite";
import { Card, Chevron, Divider, TABULAR, Tag } from "@/components/ui";

/** The nine Sets of XD's Purify Chamber, as the user plans them. */
export default function PurifyChamberScreen() {
  const { sets, described } = useChamber();
  const perfect = described.filter((d) => d.perfect).length;
  return (
    <ScrollView contentContainerClassName="gap-3 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: "Purify Chamber" }} />
      <Text className="px-1 text-callout text-ink-muted">
        Put a Shadow Pokémon in the middle of a Set and up to four others around
        it. It empties the Heart Gauge fastest when each one is super effective
        against the next, clockwise.
      </Text>
      <Card>
        {sets.map((set, i) => {
          const info = described[i]!;
          const empty = !info.shadow && info.ring.length === 0;
          return (
            <View key={i}>
              {i > 0 && <Divider className="mx-4" />}
              <Link
                href={{
                  pathname: "/orre/chamber/[set]",
                  params: { set: i + 1 },
                }}
                asChild
              >
                <Pressable
                  aria-label={`Set ${i + 1}`}
                  className="min-h-16 flex-row items-center gap-3 px-4 py-2 active:bg-sunken"
                >
                  <View className="h-12 w-12 items-center justify-center rounded-full bg-sunken">
                    {info.shadow ? (
                      <Sprite id={set.shadowId!} size={44} game="emerald" />
                    ) : (
                      <Text
                        className="text-callout font-semibold text-ink-subtle"
                        style={TABULAR}
                      >
                        {i + 1}
                      </Text>
                    )}
                  </View>
                  <View className="flex-1 gap-0.5">
                    <View className="flex-row items-center gap-2">
                      <Text className="text-body font-semibold text-ink">
                        {info.shadow?.name ?? `Set ${i + 1}`}
                      </Text>
                      {info.perfect && <Tag>Full loop</Tag>}
                    </View>
                    <Text
                      className="text-caption text-ink-subtle"
                      style={TABULAR}
                    >
                      {empty
                        ? "Empty"
                        : info.steps !== null
                          ? `~${info.steps.toLocaleString("en-US")} steps`
                          : `${info.ring.length} of 4 around it`}
                    </Text>
                  </View>
                  <View className="flex-row">
                    {set.ring.map(
                      (id, slot) =>
                        id !== null && (
                          <Sprite key={slot} id={id} size={32} game="emerald" />
                        ),
                    )}
                  </View>
                  <Chevron />
                </Pressable>
              </Link>
            </View>
          );
        })}
      </Card>
      <Text className="px-1 text-callout text-ink-muted">
        <Text className="font-semibold text-ink" style={TABULAR}>
          {perfect} of 9
        </Text>{" "}
        Sets are full loops. Shadow Lugia can only be purified here, and
        Bulbapedia says all nine Sets must be at their best for it.
      </Text>
      <Text className="px-1 text-caption text-ink-subtle">
        Rules from Bulbapedia, not read from the game itself. Steps are counted
        from a full Heart Gauge.
      </Text>
    </ScrollView>
  );
}
