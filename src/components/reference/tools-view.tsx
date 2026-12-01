import { Link } from "expo-router";
import { SymbolView, type AndroidSymbol, type SFSymbol } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { Card, Chevron, Divider, SectionTitle } from "@/components/ui";
import { useColors } from "@/theme/theme";

type ToolHref =
  "/map" | "/places" | "/ev-spots" | "/iv-calc" | "/pickup" | "/milotic";

const TOOLS: {
  href: ToolHref;
  title: string;
  subtitle: string;
  icon?: { ios: SFSymbol; android: AndroidSymbol; web: AndroidSymbol };
  itemIconId?: number;
}[] = [
  {
    href: "/map",
    icon: { ios: "map", android: "map", web: "map" },
    title: "Town Map",
    subtitle: "Tap an area to see its wild Pokémon",
  },
  {
    href: "/places",
    icon: { ios: "list.bullet", android: "list", web: "list" },
    title: "Wild Pokémon by place",
    subtitle: "Routes, caves and towns, with levels and rates",
  },
  {
    href: "/ev-spots",
    icon: { ios: "bolt.fill", android: "bolt", web: "bolt" },
    title: "EV training spots",
    subtitle: "Best routes and water spots per stat",
  },
  {
    href: "/iv-calc",
    icon: { ios: "slider.horizontal.3", android: "tune", web: "tune" },
    title: "IV & Hidden Power",
    subtitle: "Narrow IV ranges across levels and check Hidden Power",
  },
  {
    href: "/pickup",
    itemIconId: 68,
    title: "Pickup table",
    subtitle: "Emerald level brackets, Ruby/Sapphire & FR/LG",
  },
  {
    href: "/milotic",
    icon: { ios: "sparkles", android: "auto_awesome", web: "auto_awesome" },
    title: "Feebas → Milotic guide",
    subtitle: "Pokéblock Beauty planner, Dry berries & natures",
  },
];

/** Utility screens surfaced directly from Reference so they're easy to find. */
export function ToolsView() {
  const colors = useColors();

  return (
    <View className="gap-2 pb-8">
      <SectionTitle>Tools &amp; Maps</SectionTitle>
      <Card>
        {TOOLS.map((tool, index) => (
          <View key={tool.href}>
            {index > 0 && <Divider className="ml-[68px]" />}
            <Link href={tool.href} asChild>
              <Pressable className="flex-row items-center gap-3 px-4 py-3.5 active:bg-sunken">
                {tool.icon ? (
                  <View className="h-10 w-10 items-center justify-center rounded-tile bg-accent">
                    <SymbolView
                      name={tool.icon}
                      tintColor={colors["on-accent"]}
                      size={22}
                    />
                  </View>
                ) : (
                  <View className="h-10 w-10 items-center justify-center rounded-tile bg-sunken">
                    <ItemIcon id={tool.itemIconId} size={28} />
                  </View>
                )}
                <View className="flex-1">
                  <Text className="text-body font-semibold text-ink">
                    {tool.title}
                  </Text>
                  <Text className="text-caption text-ink-muted">
                    {tool.subtitle}
                  </Text>
                </View>
                <Chevron />
              </Pressable>
            </Link>
          </View>
        ))}
      </Card>
    </View>
  );
}
