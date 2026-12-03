import { Link, Stack } from "expo-router";
import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, Text, View } from "react-native";

import { CategoryIcon } from "@/components/category-icon";
import { ItemIcon } from "@/components/item-icon";
import { ChartsView } from "@/components/reference/charts-view";
import { ToolsView } from "@/components/reference/tools-view";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Pills,
  SearchField,
  Segmented,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import { listReference } from "@/db/reference-queries";
import type { PokemonType } from "@/db/schema";
import { damageClass } from "@/lib/damage-class";
import {
  filterReferenceItems,
  filterReferenceMoves,
  type ItemPocketFilter,
  type MoveCategoryFilter,
} from "@/lib/reference-filter";
import { POCKET_LABELS } from "@/lib/reference-labels";
import { REAL_TYPES } from "@/lib/type-matchups";

type Kind = "moves" | "abilities" | "items" | "charts" | "tools";

const MOVE_CATEGORY_OPTIONS: { value: MoveCategoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "physical", label: "Physical" },
  { value: "special", label: "Special" },
  { value: "status", label: "Status" },
  { value: "tm", label: "TM / HM" },
];

const ITEM_POCKET_OPTIONS: { value: ItemPocketFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "hold", label: "Hold items" },
  { value: "items", label: "Items" },
  { value: "poke-balls", label: "Poké Balls" },
  { value: "tms-hms", label: "TMs & HMs" },
  { value: "berries", label: "Berries" },
  { value: "key-items", label: "Key Items" },
];

/** Moves, abilities, items, Gen 3 charts, and companion tools. */
export default function ReferenceScreen() {
  const db = useDb();
  const all = useMemo(() => listReference(db), [db]);
  const [kind, setKind] = useState<Kind>("moves");
  const [query, setQuery] = useState("");
  const [moveCategory, setMoveCategory] = useState<MoveCategoryFilter>("all");
  const [moveType, setMoveType] = useState<PokemonType | "all">("all");
  const [itemPocket, setItemPocket] = useState<ItemPocketFilter>("all");
  const q = query.trim().toLowerCase();

  const headerTabs = (
    <>
      <Stack.Screen options={{ title: "Reference" }} />
      <Segmented
        options={[
          { value: "moves", label: "Moves" },
          { value: "abilities", label: "Abilities" },
          { value: "items", label: "Items" },
          { value: "charts", label: "Charts" },
          { value: "tools", label: "Tools" },
        ]}
        value={kind}
        onChange={(k) => setKind(k)}
        fill
      />
    </>
  );

  const filteredMoves = useMemo(
    () =>
      filterReferenceMoves(all.moves, {
        query,
        type: moveType,
        category: moveCategory,
      }),
    [all.moves, query, moveType, moveCategory],
  );

  const filteredAbilities = useMemo(
    () =>
      q
        ? all.abilities.filter((a) => a.name.toLowerCase().includes(q))
        : all.abilities,
    [all.abilities, q],
  );

  const filteredItems = useMemo(
    () => filterReferenceItems(all.items, { query, pocket: itemPocket }),
    [all.items, query, itemPocket],
  );

  if (kind === "charts" || kind === "tools") {
    return (
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
      >
        <View className="gap-3 pb-3 pt-2">{headerTabs}</View>
        {kind === "charts" ? <ChartsView /> : <ToolsView />}
      </ScrollView>
    );
  }

  const hasMoveFilters = moveCategory !== "all" || moveType !== "all";
  const hasItemFilters = itemPocket !== "all";

  const shown: {
    key: string;
    href: Href;
    name: string;
    subtitle?: string;
    badge?: string;
    left?: React.ReactNode;
    rightNode?: React.ReactNode;
    right?: string;
  }[] =
    kind === "moves"
      ? filteredMoves.map((m) => ({
          key: `m${m.id}`,
          href: { pathname: "/move/[id]", params: { id: m.id } },
          name: m.name,
          badge: m.machine ?? undefined,
          left: <TypeDot type={m.type} size={20} />,
          rightNode: <CategoryIcon cls={damageClass(m)} size={15} />,
          right: m.power === 0 ? "—" : m.power === 1 ? "var" : String(m.power),
        }))
      : kind === "abilities"
        ? filteredAbilities.map((a) => ({
            key: `a${a.id}`,
            href: { pathname: "/ability/[id]", params: { id: a.id } },
            name: a.name,
          }))
        : filteredItems.map((i) => ({
            key: `i${i.id}`,
            href: { pathname: "/item/[id]", params: { id: i.id } },
            name: i.name,
            subtitle: i.teaches ?? undefined,
            left: <ItemIcon id={i.id} size={28} />,
            right:
              itemPocket === "all" && i.pocket
                ? POCKET_LABELS[i.pocket]
                : undefined,
          }));

  const searchPlaceholder =
    kind === "moves"
      ? "Search moves or TM/HM"
      : kind === "items"
        ? "Search items or TM moves"
        : "Search abilities";

  return (
    <FlatList
      data={shown}
      keyExtractor={(r) => r.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 48 }}
      ListHeaderComponent={
        <View className="gap-3 pb-3 pt-2">
          {headerTabs}
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder={searchPlaceholder}
            clearable
          />

          {kind === "moves" && (
            <View className="gap-2">
              <Pills
                options={MOVE_CATEGORY_OPTIONS}
                value={moveCategory}
                onChange={setMoveCategory}
              />
              <Pills
                options={[
                  { value: "all" as const, label: "All types" },
                  ...REAL_TYPES.map((t) => ({
                    value: t,
                    label: t[0]!.toUpperCase() + t.slice(1),
                    left: <TypeDot type={t} size={18} />,
                  })),
                ]}
                value={moveType}
                onChange={setMoveType}
              />
              {hasMoveFilters && (
                <View className="flex-row items-center justify-between px-1">
                  <Text className="text-caption text-ink-muted" style={TABULAR}>
                    {shown.length} {shown.length === 1 ? "move" : "moves"}
                  </Text>
                  <Pressable
                    onPress={() => {
                      setMoveCategory("all");
                      setMoveType("all");
                    }}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-caption font-semibold text-accent">
                      Clear filters
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {kind === "items" && (
            <View className="gap-2">
              <Pills
                options={ITEM_POCKET_OPTIONS}
                value={itemPocket}
                onChange={setItemPocket}
              />
              {hasItemFilters && (
                <View className="flex-row items-center justify-between px-1">
                  <Text className="text-caption text-ink-muted" style={TABULAR}>
                    {shown.length} {shown.length === 1 ? "item" : "items"}
                  </Text>
                  <Pressable
                    onPress={() => setItemPocket("all")}
                    hitSlop={8}
                    className="active:opacity-60"
                  >
                    <Text className="text-caption font-semibold text-accent">
                      Clear filter
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {kind === "items" && q === "" && itemPocket === "all" && (
            <Link href="/pickup" asChild>
              <Pressable className="active:opacity-80">
                <Card className="flex-row items-center gap-3 px-4 py-3">
                  <ItemIcon id={68} size={28} />
                  <View className="flex-1">
                    <Text className="text-body font-semibold text-ink">
                      Pickup table
                    </Text>
                    <Text className="text-caption text-ink-muted">
                      Emerald level brackets, Ruby/Sapphire &amp; FR/LG
                    </Text>
                  </View>
                  <Chevron />
                </Card>
              </Pressable>
            </Link>
          )}
        </View>
      }
      ListEmptyComponent={
        <Text className="p-8 text-center text-body text-ink-muted">
          {q ? `Nothing matches “${query}”.` : "Nothing matches these filters."}
        </Text>
      }
      renderItem={({ item: r, index }) => (
        <Link href={r.href} asChild>
          <Pressable
            className={`flex-row items-center gap-3 bg-surface px-4 py-3 active:bg-sunken ${
              index === 0 ? "rounded-t-card" : ""
            } ${index === shown.length - 1 ? "rounded-b-card" : "border-b border-line"}`}
          >
            {r.left}
            <View className="flex-1 gap-0.5">
              <View className="flex-row items-center gap-2">
                <Text
                  className="shrink text-body font-semibold text-ink"
                  numberOfLines={1}
                >
                  {r.name}
                </Text>
                {r.badge && <Tag>{r.badge}</Tag>}
              </View>
              {r.subtitle && (
                <Text className="text-caption text-ink-muted" numberOfLines={1}>
                  {r.subtitle}
                </Text>
              )}
            </View>
            {r.rightNode}
            {r.right && (
              <Text
                className={`text-callout text-ink-muted ${kind === "moves" ? "w-9 text-right" : ""}`}
                style={TABULAR}
              >
                {r.right}
              </Text>
            )}
            <Chevron />
          </Pressable>
        </Link>
      )}
    />
  );
}

type Href = React.ComponentProps<typeof Link>["href"];
