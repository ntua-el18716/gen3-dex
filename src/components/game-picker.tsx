import { SymbolView } from "expo-symbols";
import { useColorScheme } from "nativewind";
import { startTransition, useOptimistic, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import { GAMES, type Game } from "@/db/schema";
import { GENERATION } from "@/lib/app-info";
import { GAME_INFO, GAME_REGION_NAME } from "@/lib/games";
import { useAppSettings } from "@/state/app-settings";
import { useCurrentGame } from "@/state/current-game";
import { GAME_ACCENTS } from "@/theme/colors";
import { useColors } from "@/theme/theme";

import { ModalCardMotion } from "./motion";
import { Divider, Segmented } from "./ui";

const OPTIONS = GAMES.map((g) => ({
  value: g,
  label: GAME_INFO[g].short,
  a11yLabel: GAME_INFO[g].name,
}));

function rgbString([r, g, b]: readonly [number, number, number]) {
  return `rgb(${r}, ${g}, ${b})`;
}

type Props = {
  /** Shares its row with another control. */
  compact?: boolean;
  /** A small see-through button, for headers with little room. */
  pill?: boolean;
  className?: string;
};

/**
 * Switches the app's game, in the style chosen in Settings: one button that
 * opens a menu, or a row with a button per game. A `pill` is always the menu.
 */
export function GamePicker(props: Props) {
  const { gamePicker } = useAppSettings();
  if (gamePicker === "buttons" && !props.pill)
    return <GameButtons {...props} />;
  return <GameMenu {...props} />;
}

/** The selected game is filled with the accent, which is its colour. */
function GameButtons({ compact = false, className = "" }: Props) {
  const { game, setGame } = useCurrentGame();
  // The tapped game shows at once, while the app re-renders for it.
  const [shown, setShown] = useOptimistic(game);
  return (
    <View className={className} style={compact ? { minWidth: 176 } : undefined}>
      <Segmented
        options={OPTIONS}
        value={shown}
        onChange={(next) =>
          startTransition(() => {
            setShown(next);
            setGame(next);
          })
        }
        tone="accent"
        fill
      />
    </View>
  );
}

/** One button showing the current game; tapping it opens the list of games. */
function GameMenu({ compact = false, pill = false, className = "" }: Props) {
  const { game, setGame } = useCurrentGame();
  const colors = useColors();
  const scheme = useColorScheme().colorScheme === "dark" ? "dark" : "light";
  const [open, setOpen] = useState(false);

  const info = GAME_INFO[game];
  const activeColor = rgbString(GAME_ACCENTS[scheme][game]);

  const choose = (next: Game) => {
    setOpen(false);
    if (next === game) return;
    // Let the modal close immediately on the next frame, then apply the
    // app-wide game & theme switch as a non-blocking transition.
    requestAnimationFrame(() => {
      startTransition(() => setGame(next));
    });
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        role="button"
        aria-label={`Game: ${info.name}. Tap to change.`}
        aria-haspopup="menu"
        aria-expanded={open}
        hitSlop={pill ? 6 : undefined}
        className={
          pill
            ? `h-9 flex-row items-center gap-1.5 rounded-full bg-surface/75 pl-3 pr-2.5 active:opacity-60 ${className}`
            : `h-11 flex-row items-center rounded-tile bg-surface active:opacity-75 ${
                compact
                  ? "justify-between gap-2 px-3"
                  : "justify-between px-3.5"
              } ${className}`
        }
      >
        <View className={`flex-row items-center ${pill ? "gap-2" : "gap-2.5"}`}>
          <View
            className={
              pill ? "h-2.5 w-2.5 rounded-full" : "h-3 w-3 rounded-full"
            }
            style={{ backgroundColor: activeColor }}
          />
          <Text
            className="text-callout font-semibold text-ink"
            numberOfLines={1}
          >
            {info.name}
          </Text>
          {!compact && !pill && (
            <Text className="text-caption text-ink-subtle">
              {GAME_REGION_NAME[game]}
            </Text>
          )}
        </View>
        <SymbolView
          name={{
            ios: "chevron.up.chevron.down",
            android: "unfold_more",
            web: "unfold_more",
          }}
          tintColor={colors["ink-subtle"]}
          size={pill ? 14 : 16}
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
            className="absolute inset-0"
            aria-label="Close game picker"
          />
          <ModalCardMotion style={{ width: "100%", maxWidth: 340 }}>
            <View className="w-full overflow-hidden rounded-card bg-surface">
              <View className="flex-row items-baseline justify-between px-4 pb-2.5 pt-4">
                <Text className="text-headline font-bold text-ink">
                  Select game
                </Text>
                <Text className="text-caption font-medium text-ink-subtle">
                  Gen {GENERATION}
                </Text>
              </View>
              <Divider />
              {GAMES.map((g, i) => {
                const gInfo = GAME_INFO[g];
                const gColor = rgbString(GAME_ACCENTS[scheme][g]);
                const selected = g === game;
                return (
                  <View key={g}>
                    {i > 0 && <Divider className="ml-14" />}
                    <Pressable
                      onPress={() => choose(g)}
                      role="radio"
                      aria-checked={selected}
                      android_ripple={{ color: colors.sunken }}
                      className={`flex-row items-center gap-3 px-4 py-3 active:bg-sunken ${
                        selected ? "bg-sunken/60" : ""
                      }`}
                    >
                      <View
                        className="h-8 w-8 items-center justify-center rounded-full"
                        style={{ backgroundColor: gColor }}
                      >
                        <Text
                          className="text-caption font-bold"
                          style={{ color: colors["on-accent"] }}
                        >
                          {gInfo.short}
                        </Text>
                      </View>
                      <View className="flex-1">
                        <Text className="text-body font-semibold text-ink">
                          Pokémon {gInfo.name}
                        </Text>
                        <Text className="text-caption text-ink-subtle">
                          {GAME_REGION_NAME[g]}
                        </Text>
                      </View>
                      {selected && (
                        <SymbolView
                          name={{
                            ios: "checkmark",
                            android: "check",
                            web: "check",
                          }}
                          tintColor={gColor}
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
