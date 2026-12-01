import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Card, Chevron, Divider, TABULAR, Tag } from "@/components/ui";
import type { ItemObtainEntry, MoveTutorEntry } from "@/db/reference-queries";
import { formatCost, ITEM_LOCATION_KIND_LABELS } from "@/lib/reference-labels";
import { useColors } from "@/theme/theme";

const SHOP_COLLAPSE_THRESHOLD = 4;

/**
 * Displays where an item (or TM/HM) can be obtained in the current game.
 * Collapses long Poké Mart lists (> 3 shops) into a tidy expandable row.
 */
export function ItemLocationsList({
  locations,
  emptyText,
}: {
  locations: ItemObtainEntry[];
  emptyText?: string;
}) {
  const colors = useColors();
  const [shopsExpanded, setShopsExpanded] = useState(false);

  if (locations.length === 0) {
    return emptyText ? (
      <Text className="px-1 text-body text-ink-muted">{emptyText}</Text>
    ) : null;
  }

  const shops = locations.filter((l) => l.kind === "shop" && l.cost === null);
  const direct =
    shops.length >= SHOP_COLLAPSE_THRESHOLD
      ? locations.filter((l) => !(l.kind === "shop" && l.cost === null))
      : locations;
  const collapseShops = shops.length >= SHOP_COLLAPSE_THRESHOLD;

  return (
    <Card>
      {direct.map((loc, i) => (
        <View key={loc.id}>
          {i > 0 && <Divider className="ml-4" />}
          <ItemLocationRow entry={loc} />
        </View>
      ))}
      {collapseShops && (
        <View>
          {direct.length > 0 && <Divider className="ml-4" />}
          <Pressable
            onPress={() => setShopsExpanded((v) => !v)}
            aria-expanded={shopsExpanded}
            className="flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
          >
            <View className="flex-1 gap-0.5">
              <View className="flex-row items-center gap-2">
                <Text className="text-body font-semibold text-ink">
                  {`Sold at ${shops.length} Poké Marts`}
                </Text>
                <Tag>Shop</Tag>
              </View>
              {!shopsExpanded && (
                <Text className="text-caption text-ink-muted" numberOfLines={1}>
                  {shops
                    .slice(0, 3)
                    .map((s) => s.locationName)
                    .join(", ")}
                  {shops.length > 3 ? ` +${shops.length - 3} more` : ""}
                </Text>
              )}
            </View>
            <SymbolView
              name={{
                ios: shopsExpanded ? "chevron.up" : "chevron.down",
                android: shopsExpanded ? "expand_less" : "expand_more",
                web: shopsExpanded ? "expand_less" : "expand_more",
              }}
              tintColor={colors["ink-subtle"]}
              size={18}
            />
          </Pressable>
          {shopsExpanded &&
            shops.map((s) => (
              <View key={s.id}>
                <Divider className="ml-4" />
                <ItemLocationRow entry={s} compact />
              </View>
            ))}
        </View>
      )}
    </Card>
  );
}

function ItemLocationRow({
  entry,
  compact = false,
}: {
  entry: ItemObtainEntry;
  compact?: boolean;
}) {
  const costText = formatCost(entry.cost, entry.costUnit);
  const countText = entry.count > 1 ? `×${entry.count}` : null;
  const rightText = [costText, countText].filter(Boolean).join(" · ");

  const content = (
    <View
      className={`flex-row items-center gap-3 px-4 ${compact ? "py-2.5" : "py-3"}`}
    >
      <View className="flex-1 gap-1">
        <Text className="text-body font-semibold text-ink">
          {entry.locationName}
        </Text>
        <View className="flex-row flex-wrap items-center gap-1.5">
          {!compact && <Tag>{ITEM_LOCATION_KIND_LABELS[entry.kind]}</Tag>}
          {entry.note && (
            <Text className="text-caption text-ink-muted">{entry.note}</Text>
          )}
        </View>
      </View>
      {rightText !== "" && (
        <Text
          className="text-callout font-semibold text-ink-muted"
          style={TABULAR}
        >
          {rightText}
        </Text>
      )}
      {entry.hasPlacePage && <Chevron />}
    </View>
  );

  if (entry.hasPlacePage) {
    return (
      <Link
        href={{ pathname: "/places/[id]", params: { id: entry.locationId } }}
        asChild
      >
        <Pressable className="active:bg-sunken">{content}</Pressable>
      </Link>
    );
  }
  return content;
}

/** Displays Move Tutor locations for a move in the current game. */
export function MoveTutorsList({ tutors }: { tutors: MoveTutorEntry[] }) {
  if (tutors.length === 0) return null;
  return (
    <Card>
      {tutors.map((t, i) => {
        const costText = formatCost(t.cost, t.costUnit);
        const body = (
          <View className="flex-row items-center gap-3 px-4 py-3">
            <View className="flex-1 gap-1">
              <Text className="text-body font-semibold text-ink">
                {t.locationName}
              </Text>
              <View className="flex-row flex-wrap items-center gap-1.5">
                <Tag>{t.repeatable ? "Repeatable" : "Once per save"}</Tag>
                {t.note && t.note !== "Once per save" && (
                  <Text className="text-caption text-ink-muted">
                    {t.note.replace(/^Once per save · /, "")}
                  </Text>
                )}
              </View>
            </View>
            {costText && (
              <Text
                className="text-callout font-bold text-accent"
                style={TABULAR}
              >
                {costText}
              </Text>
            )}
            {t.hasPlacePage && <Chevron />}
          </View>
        );
        return (
          <View key={t.id}>
            {i > 0 && <Divider className="ml-4" />}
            {t.hasPlacePage ? (
              <Link
                href={{
                  pathname: "/places/[id]",
                  params: { id: t.locationId },
                }}
                asChild
              >
                <Pressable className="active:bg-sunken">{body}</Pressable>
              </Link>
            ) : (
              body
            )}
          </View>
        );
      })}
    </Card>
  );
}
