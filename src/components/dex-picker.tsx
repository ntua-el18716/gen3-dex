import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import type { Game } from "@/db/schema";
import { GAME_INFO } from "@/lib/games";
import type { DexScope } from "@/lib/pokedex-filter";
import { useColors } from "@/theme/theme";

import { ModalCardMotion } from "./motion";
import { Divider, TABULAR } from "./ui";

export type { DexScope };

export function dexTitle(scope: DexScope, game: Game): string {
  switch (scope) {
    case "hoenn":
      return "Hoenn Dex";
    case "kanto":
      return "Kanto Dex";
    case "obtainable":
      return `${GAME_INFO[game].name} Dex`;
    default:
      return "National Dex";
  }
}

function buttonLabel(scope: DexScope, game: Game): string {
  switch (scope) {
    case "hoenn":
      return "Hoenn";
    case "kanto":
      return "Kanto";
    case "obtainable":
      return `In ${GAME_INFO[game].short}`;
    default:
      return "National";
  }
}

/**
 * Single dropdown button + modal picker for choosing which Pokédex to browse
 * (National, Hoenn, Kanto, or Obtainable in the current game).
 */
export function DexPicker({
  value,
  onChange,
  game,
  counts,
  className = "",
}: {
  value: DexScope;
  onChange: (scope: DexScope) => void;
  game: Game;
  counts: Record<DexScope, number>;
  className?: string;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const gameName = GAME_INFO[game].name;

  const options: { value: DexScope; name: string; note: string }[] = [
    {
      value: "national",
      name: "National Dex",
      note: "All Gen III Pokémon (#001–#386)",
    },
    {
      value: "hoenn",
      name: "Hoenn Dex",
      note: "Hoenn regional numbering",
    },
    {
      value: "kanto",
      name: "Kanto Dex",
      note: "Original 151 Pokémon",
    },
    {
      value: "obtainable",
      name: `In ${gameName}`,
      note: `Obtainable in ${gameName} alone`,
    },
  ];

  const choose = (next: DexScope) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        role="button"
        aria-label={`Pokédex: ${dexTitle(value, game)}. Tap to change.`}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`h-11 flex-row items-center justify-between gap-2 rounded-tile bg-surface px-3 active:opacity-75 ${className}`}
      >
        <View className="flex-row items-center gap-2">
          <SymbolView
            name={{
              ios: "list.bullet.rectangle",
              android: "menu_book",
              web: "menu_book",
            }}
            tintColor={colors["ink-subtle"]}
            size={15}
          />
          <Text
            className="text-callout font-semibold text-ink"
            numberOfLines={1}
          >
            {buttonLabel(value, game)}
          </Text>
        </View>
        <SymbolView
          name={{
            ios: "chevron.up.chevron.down",
            android: "unfold_more",
            web: "unfold_more",
          }}
          tintColor={colors["ink-subtle"]}
          size={16}
        />
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View
          className="flex-1 items-center justify-center px-6"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
        >
          <Pressable
            onPress={() => setOpen(false)}
            aria-label="Close Pokédex picker"
            className="absolute inset-0"
          />
          <ModalCardMotion style={{ width: "100%", maxWidth: 340 }}>
            <View className="w-full overflow-hidden rounded-card bg-surface">
              <View className="flex-row items-baseline justify-between px-4 pb-2.5 pt-4">
                <Text className="text-headline font-bold text-ink">
                  Select Pokédex
                </Text>
                <Text className="text-caption font-medium text-ink-subtle">
                  {gameName}
                </Text>
              </View>
              <Divider />
              {options.map((opt, i) => {
                const selected = opt.value === value;
                return (
                  <View key={opt.value}>
                    {i > 0 && <Divider className="ml-4" />}
                    <Pressable
                      onPress={() => choose(opt.value)}
                      role="radio"
                      aria-checked={selected}
                      android_ripple={{ color: colors.sunken }}
                      className={`flex-row items-center gap-3 px-4 py-3 active:bg-sunken ${
                        selected ? "bg-sunken/60" : ""
                      }`}
                    >
                      <View className="flex-1">
                        <Text className="text-body font-semibold text-ink">
                          {opt.name}
                        </Text>
                        <Text className="text-caption text-ink-subtle">
                          {opt.note}
                        </Text>
                      </View>
                      <Text
                        className="text-caption font-semibold text-ink-subtle"
                        style={TABULAR}
                      >
                        {counts[opt.value]}
                      </Text>
                      {selected && (
                        <SymbolView
                          name={{
                            ios: "checkmark",
                            android: "check",
                            web: "check",
                          }}
                          tintColor={colors.accent}
                          size={18}
                        />
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ModalCardMotion>
        </View>
      </Modal>
    </>
  );
}
