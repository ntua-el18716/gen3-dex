import { Link } from "expo-router";
import { useDeferredValue, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Card, Chevron, Divider, SearchField, TABULAR } from "@/components/ui";
import type { EggGroupCatalogEntry } from "@/db/breeding-queries";
import type { EggGroup, Game } from "@/db/schema";
import { titleCase } from "@/lib/pokemon-format";

const STEPS_PER_CYCLE = 256;

/** Iconic Gen 3 representative sprite for each Egg Group pill. */
const EGG_GROUP_MASCOT: Record<EggGroup, number> = {
  monster: 248, // Tyranitar
  "water-1": 260, // Swampert
  bug: 212, // Scizor
  flying: 277, // Swellow
  field: 25, // Pikachu
  fairy: 35, // Clefairy
  grass: 254, // Sceptile
  "human-like": 65, // Alakazam
  "water-3": 342, // Crawdaunt
  mineral: 376, // Metagross
  amorphous: 94, // Gengar
  "water-2": 130, // Gyarados
  ditto: 132, // Ditto
  dragon: 373, // Salamence
  undiscovered: 384, // Rayquaza
};

type Props = {
  catalog: EggGroupCatalogEntry[];
  game: Game;
};

/**
 * Browse all 15 Gen 3 Egg Groups and spot dual-group "bridge" species for
 * chain breeding. Tapping a secondary egg group chip jumps straight to it.
 */
export function EggGroupsTab({ catalog, game }: Props) {
  const [selectedGroup, setSelectedGroup] = useState<EggGroup>("field");
  const [bridgesOnly, setBridgesOnly] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const q = deferredQuery.trim().toLowerCase();

  const active = useMemo(
    () => catalog.find((c) => c.group === selectedGroup) ?? catalog[0]!,
    [catalog, selectedGroup],
  );

  const members = useMemo(() => {
    return active.members.filter((m) => {
      if (bridgesOnly && m.eggGroup2 === null) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.eggGroup1 !== selectedGroup &&
          titleCase(m.eggGroup1).toLowerCase().includes(q)) ||
        (m.eggGroup2 !== null &&
          m.eggGroup2 !== selectedGroup &&
          titleCase(m.eggGroup2).toLowerCase().includes(q))
      );
    });
  }, [active.members, bridgesOnly, q, selectedGroup]);

  const isEmerald = game === "emerald";

  return (
    <View className="gap-3">
      {/* 15 Egg Group pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
      >
        {catalog.map((entry) => {
          const on = entry.group === selectedGroup;
          return (
            <Pressable
              key={entry.group}
              onPress={() => {
                setSelectedGroup(entry.group);
                setBridgesOnly(false);
              }}
              role="tab"
              aria-selected={on}
              className={`flex-row items-center gap-1.5 rounded-full py-1 pl-1.5 pr-3 active:opacity-70 ${
                on ? "bg-accent" : "bg-surface"
              }`}
            >
              <View
                className={`h-6 w-6 items-center justify-center rounded-full ${
                  on ? "bg-white/20" : "bg-sunken"
                }`}
              >
                <Sprite
                  id={EGG_GROUP_MASCOT[entry.group]}
                  size={22}
                  game={game}
                />
              </View>
              <Text
                className={`text-caption font-semibold ${
                  on ? "text-on-accent" : "text-ink"
                }`}
              >
                {titleCase(entry.group)}
              </Text>
              <Text
                className={`text-[11px] font-medium ${
                  on ? "text-on-accent/80" : "text-ink-subtle"
                }`}
                style={TABULAR}
              >
                {entry.members.length}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Search + Dual-group bridge toggle */}
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={`Filter ${titleCase(selectedGroup)}`}
            clearable
          />
        </View>
        {active.bridgeCount > 0 && (
          <Pressable
            onPress={() => setBridgesOnly((v) => !v)}
            role="switch"
            aria-checked={bridgesOnly}
            className={`h-11 items-center justify-center rounded-tile px-3 active:opacity-75 ${
              bridgesOnly ? "bg-accent" : "bg-surface"
            }`}
          >
            <Text
              className={`text-caption font-semibold ${
                bridgesOnly ? "text-on-accent" : "text-ink-muted"
              }`}
            >
              Bridges ({active.bridgeCount})
            </Text>
          </Pressable>
        )}
      </View>

      <Text className="px-1 text-caption text-ink-subtle">
        {selectedGroup === "undiscovered"
          ? "Cannot breed (legendaries, babies & Unown — evolve babies first)."
          : selectedGroup === "ditto"
            ? "Ditto breeds with every group except Undiscovered and itself."
            : "Dual-group Pokémon bridge two Egg Groups for chain breeding — tap a group pill to jump."}
      </Text>

      <Card>
        {members.map((m, i) => {
          const otherGroup =
            m.eggGroup1 === selectedGroup ? m.eggGroup2 : m.eggGroup1;
          const steps = m.eggCycles * STEPS_PER_CYCLE;
          const fastSteps = Math.ceil(m.eggCycles / 2) * STEPS_PER_CYCLE;
          return (
            <View key={m.id}>
              {i > 0 && <Divider className="ml-16" />}
              <Link
                href={{ pathname: "/pokemon/[id]", params: { id: m.id } }}
                asChild
              >
                <Pressable className="flex-row items-center gap-3 px-3.5 py-2.5 active:bg-sunken">
                  <Sprite id={m.id} size={46} game={game} />
                  <View className="flex-1 gap-0.5">
                    <View className="flex-row items-center gap-1.5">
                      <Text
                        className="shrink text-body font-semibold text-ink"
                        numberOfLines={1}
                      >
                        {m.name}
                      </Text>
                      <View className="flex-row gap-0.5">
                        <TypeDot type={m.type1} size={14} />
                        {m.type2 && <TypeDot type={m.type2} size={14} />}
                      </View>
                    </View>
                    <Text
                      className="text-caption text-ink-subtle"
                      style={TABULAR}
                    >
                      {isEmerald
                        ? `${steps.toLocaleString("en")} steps (${fastSteps.toLocaleString("en")} w/ Flame Body)`
                        : `${steps.toLocaleString("en")} steps (${m.eggCycles} cycles)`}
                    </Text>
                  </View>

                  {otherGroup && (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        setSelectedGroup(otherGroup);
                        setBridgesOnly(false);
                        setQuery("");
                      }}
                      hitSlop={6}
                      className="rounded-full bg-accent/15 px-2.5 py-1 active:opacity-70"
                    >
                      <Text className="text-[11px] font-semibold text-accent">
                        + {titleCase(otherGroup)}
                      </Text>
                    </Pressable>
                  )}
                  <Chevron />
                </Pressable>
              </Link>
            </View>
          );
        })}
        {members.length === 0 && (
          <Text className="p-6 text-center text-callout text-ink-muted">
            No Pokémon match this filter.
          </Text>
        )}
      </Card>
    </View>
  );
}
