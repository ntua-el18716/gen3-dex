import { FlatList, Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Sprite } from "@/components/sprite";
import { Card, TABULAR, Tag } from "@/components/ui";
import { GAME_INFO } from "@/lib/games";
import type { Team, TeamMember } from "@/lib/teams";

export type TeamMemberChoice = {
  teamId: string;
  teamName: string;
  game: Team["game"];
  slot: number;
  member: TeamMember;
  pokemonName: string;
};

/**
 * Page-sheet modal for picking a saved team Pokémon (used by EV training
 * counter and IV calculator to load/apply EVs or IVs directly).
 */
export function TeamMemberPickerModal({
  visible,
  title,
  subtitle,
  choices,
  selectedKey,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  choices: TeamMemberChoice[];
  /** Optional `${teamId}:${slot}` to highlight the currently linked member. */
  selectedKey?: string | null;
  onSelect: (choice: TeamMemberChoice) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 bg-canvas"
        style={{ paddingTop: Math.max(16, insets.top) }}
      >
        <View className="flex-row items-center justify-between px-4 pb-2">
          <Text className="text-headline font-bold text-ink">{title}</Text>
          <Pressable onPress={onClose} hitSlop={8}>
            <Text className="text-body font-semibold text-accent">Done</Text>
          </Pressable>
        </View>
        {subtitle && (
          <Text className="px-4 pb-3 text-caption text-ink-muted">
            {subtitle}
          </Text>
        )}

        <FlatList
          data={choices}
          keyExtractor={(c) => `${c.teamId}:${c.slot}`}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
          ListEmptyComponent={
            <Card className="gap-1.5 p-5">
              <Text className="text-body font-semibold text-ink">
                No team Pokémon yet
              </Text>
              <Text className="text-callout text-ink-muted">
                Add a Pokémon in the Teams tab first to sync EVs or IVs with it.
              </Text>
            </Card>
          }
          renderItem={({ item, index }) => {
            const key = `${item.teamId}:${item.slot}`;
            const isSelected = key === selectedKey;
            return (
              <Pressable
                onPress={() => onSelect(item)}
                className={`flex-row items-center gap-3 bg-surface px-3 py-2.5 active:bg-sunken ${
                  index === 0 ? "rounded-t-card" : "border-t border-line"
                } ${index === choices.length - 1 ? "rounded-b-card" : ""}`}
              >
                <Sprite id={item.member.pokemonId} size={40} game={item.game} />
                <View className="flex-1 gap-0.5">
                  <Text
                    className="text-body font-semibold text-ink"
                    numberOfLines={1}
                  >
                    {item.pokemonName}
                  </Text>
                  <Text
                    className="text-caption text-ink-muted"
                    numberOfLines={1}
                  >
                    {item.teamName} · {GAME_INFO[item.game].name} · Lv{" "}
                    <Text style={TABULAR}>{item.member.level}</Text>
                  </Text>
                </View>
                {isSelected && <Tag>Linked</Tag>}
              </Pressable>
            );
          }}
        />
      </View>
    </Modal>
  );
}
