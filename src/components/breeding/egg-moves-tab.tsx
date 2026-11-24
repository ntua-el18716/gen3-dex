import { Link } from "expo-router";
import { useDeferredValue, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Card, Divider, SearchField, TABULAR } from "@/components/ui";
import type { EggMoveSpeciesEntry } from "@/db/breeding-queries";
import type { Game } from "@/db/schema";
import { formatEggGroups } from "@/lib/breeding";

const INITIAL_LIMIT = 40;

type Props = {
  entries: EggMoveSpeciesEntry[];
  game: Game;
};

/**
 * Searchable Egg Move Finder: search either by Pokémon ("Salamence") or by
 * move ("Dragon Dance") and tap any move chip to open the full Gen 3 breeding
 * chain planner.
 */
export function EggMovesTab({ entries, game }: Props) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const q = deferredQuery.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!q) return entries;
    const out: EggMoveSpeciesEntry[] = [];
    for (const entry of entries) {
      const nameHit = entry.name.toLowerCase().includes(q);
      if (nameHit) {
        out.push(entry);
        continue;
      }
      const moveHits = entry.moves.filter((m) =>
        m.name.toLowerCase().includes(q),
      );
      if (moveHits.length > 0) {
        out.push({ ...entry, moves: moveHits });
      }
    }
    return out;
  }, [entries, q]);

  const shown =
    expanded || q.length > 0 ? matches : matches.slice(0, INITIAL_LIMIT);
  const remaining = matches.length - shown.length;

  return (
    <View className="gap-3">
      <SearchField
        value={query}
        onChange={(next) => {
          setQuery(next);
          if (expanded) setExpanded(false);
        }}
        placeholder="Search Pokémon or egg move (e.g. Dragon Dance)"
        clearable
      />

      <Text className="px-1 text-caption text-ink-subtle" style={TABULAR}>
        {q
          ? `${matches.length} matching ${matches.length === 1 ? "Pokémon" : "Pokémon"} · tap any move for chains`
          : `${entries.length} Pokémon with egg moves · tap any move for fathers & chains`}
      </Text>

      {shown.length === 0 ? (
        <Card className="items-center gap-1 p-6">
          <Text className="text-body font-semibold text-ink">
            No matching egg moves
          </Text>
          <Text className="text-center text-caption text-ink-muted">
            Try searching another Pokémon or move name.
          </Text>
        </Card>
      ) : (
        <View className="gap-2.5">
          {shown.map((entry) => {
            const groups = [entry.eggGroup1, entry.eggGroup2].filter(
              (g): g is NonNullable<typeof g> => g !== null,
            );
            return (
              <Card key={entry.id} className="gap-2.5 p-3.5">
                <Link
                  href={{ pathname: "/pokemon/[id]", params: { id: entry.id } }}
                  asChild
                >
                  <Pressable className="flex-row items-center gap-2.5 active:opacity-75">
                    <Sprite id={entry.id} size={44} game={game} />
                    <View className="flex-1 gap-0.5">
                      <Text
                        className="text-body font-bold text-ink"
                        numberOfLines={1}
                      >
                        {entry.name}
                      </Text>
                      <Text
                        className="text-caption text-ink-subtle"
                        numberOfLines={1}
                      >
                        {formatEggGroups(groups)}
                      </Text>
                    </View>
                    <View className="flex-row gap-1">
                      <TypeDot type={entry.type1} size={18} />
                      {entry.type2 && <TypeDot type={entry.type2} size={18} />}
                    </View>
                  </Pressable>
                </Link>

                <Divider />

                <View className="flex-row flex-wrap gap-1.5">
                  {entry.moves.map((m) => (
                    <Link
                      key={m.id}
                      href={{
                        pathname: "/breed",
                        params: { pokemon: entry.id, move: m.id },
                      }}
                      asChild
                    >
                      <Pressable className="flex-row items-center gap-1.5 rounded-full bg-sunken py-1 pl-1.5 pr-2.5 active:opacity-70">
                        <TypeDot type={m.type} size={16} />
                        <Text className="text-caption font-semibold text-ink">
                          {m.name}
                        </Text>
                      </Pressable>
                    </Link>
                  ))}
                </View>
              </Card>
            );
          })}

          {remaining > 0 && (
            <Pressable
              onPress={() => setExpanded(true)}
              className="h-11 items-center justify-center rounded-tile bg-surface active:opacity-75"
            >
              <Text className="text-callout font-semibold text-accent">
                Show all {matches.length} Pokémon ({remaining} more)
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}
