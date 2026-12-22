import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Chevron, Divider, SearchField, Tag } from "@/components/ui";
import type { BreedingGoalMeta, EggGroupMember } from "@/db/breeding-queries";
import type { Game } from "@/db/schema";
import { DITTO_ID, formatEggGroups } from "@/lib/breeding";
import { titleCase } from "@/lib/pokemon-format";
import { useColors } from "@/theme/theme";

type Props = {
  visible: boolean;
  meta: BreedingGoalMeta | null;
  game: Game;
  onClose: () => void;
};

function PartnerDivider() {
  return <Divider className="ml-16" />;
}

/** Modal listing compatible breeding partners (Egg Group matches + Ditto) for a Goal Pokémon. */
export function PartnersModal({ visible, meta, game, onClose }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && meta && (
        <PartnersModalContent
          key={meta.species.id}
          meta={meta}
          game={game}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

function PartnersModalContent({
  meta,
  game,
  onClose,
}: {
  meta: BreedingGoalMeta;
  game: Game;
  onClose: () => void;
}) {
  const colors = useColors();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return meta.partners;
    return meta.partners.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        titleCase(p.eggGroup1).toLowerCase().includes(q) ||
        (p.eggGroup2 && titleCase(p.eggGroup2).toLowerCase().includes(q)),
    );
  }, [meta.partners, query]);

  const subtitle = meta.dittoOnly
    ? "Ditto only (genderless / male-only line)"
    : `${formatEggGroups(meta.eggGroups)} · ${meta.partners.length} compatible`;

  const openPartner = (member: EggGroupMember) => {
    onClose();
    router.push(`/pokemon/${member.id}`);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 items-center justify-center px-4 py-10"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
    >
      <Pressable
        onPress={onClose}
        aria-label="Dismiss compatible partners"
        className="absolute inset-0"
      />
      <ModalCardMotion
        style={{ width: "100%", maxWidth: 420, maxHeight: "82%" }}
      >
        <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
          {/* Header */}
          <View className="flex-row items-center justify-between gap-3 px-4 pb-3 pt-4">
            <View className="flex-1 flex-row items-center gap-2.5">
              <Sprite id={meta.species.id} size={40} game={game} />
              <View className="flex-1 gap-0.5">
                <Text
                  className="text-headline font-bold text-ink"
                  numberOfLines={1}
                >
                  {meta.species.name} partners
                </Text>
                <Text className="text-caption text-ink-muted" numberOfLines={1}>
                  {subtitle}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={8}
              aria-label="Close compatible partners"
              className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
            >
              <SymbolView
                name={{ ios: "xmark", android: "close", web: "close" }}
                tintColor={colors.ink}
                size={14}
              />
            </Pressable>
          </View>

          {meta.partners.length > 8 && (
            <View className="px-4 pb-3">
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Filter partners or egg group…"
                clearable
              />
            </View>
          )}

          <Divider />

          <FlatList
            data={filtered}
            keyExtractor={(item) => String(item.id)}
            initialNumToRender={14}
            maxToRenderPerBatch={12}
            windowSize={5}
            style={{ flexGrow: 0, flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            ItemSeparatorComponent={PartnerDivider}
            ListEmptyComponent={
              <View className="items-center px-6 py-10">
                <Text className="text-callout text-ink-muted">
                  No partners match “{query}”.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const groups =
                item.id === DITTO_ID
                  ? "Ditto"
                  : [item.eggGroup1, item.eggGroup2]
                      .filter((g): g is NonNullable<typeof g> => g !== null)
                      .map(titleCase)
                      .join(" · ");
              return (
                <Pressable
                  onPress={() => openPartner(item)}
                  className="flex-row items-center gap-3 px-4 py-2.5 active:bg-sunken/70"
                >
                  <Sprite id={item.id} size={40} game={game} />
                  <View className="flex-1 gap-0.5">
                    <View className="flex-row items-center gap-1.5">
                      <Text
                        className="text-body font-semibold text-ink"
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      {item.id === DITTO_ID && <Tag>Any group</Tag>}
                    </View>
                    <Text
                      className="text-caption text-ink-subtle"
                      numberOfLines={1}
                    >
                      {groups}
                    </Text>
                  </View>
                  <View className="flex-row items-center gap-1">
                    <TypeDot type={item.type1} size={18} />
                    {item.type2 && <TypeDot type={item.type2} size={18} />}
                  </View>
                  <Chevron />
                </Pressable>
              );
            }}
          />
        </View>
      </ModalCardMotion>
    </KeyboardAvoidingView>
  );
}
