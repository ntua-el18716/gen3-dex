import { SymbolView } from "expo-symbols";
import { Modal, Pressable, ScrollView, Switch, Text, View } from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { Divider, Label } from "@/components/ui";
import type { Game } from "@/db/schema";
import { confirmAction } from "@/lib/confirm";
import { GAME_INFO } from "@/lib/games";
import {
  fossilOptions,
  starterOptions,
  type OakChoices,
  type OakDojoChoice,
  type OakEeveeChoice,
  type OakLatiChoice,
} from "@/lib/oak-challenge";
import { useColors } from "@/theme/theme";

const DOJO_OPTIONS: { value: OakDojoChoice; id: number; label: string }[] = [
  { value: "hitmonlee", id: 106, label: "Hitmonlee" },
  { value: "hitmonchan", id: 107, label: "Hitmonchan" },
];

const EEVEE_OPTIONS: { value: OakEeveeChoice; id: number; label: string }[] = [
  { value: "vaporeon", id: 134, label: "Vaporeon" },
  { value: "jolteon", id: 135, label: "Jolteon" },
  { value: "flareon", id: 136, label: "Flareon" },
];

const LATI_OPTIONS: { value: OakLatiChoice; id: number; label: string }[] = [
  { value: "latias", id: 380, label: "Red · Latias" },
  { value: "latios", id: 381, label: "Blue · Latios" },
];

const FRLG_ROAMER_NOTE: Record<OakChoices["starter"], string> = {
  grass: "Post-Game Roamer: Entei",
  fire: "Post-Game Roamer: Suicune",
  water: "Post-Game Roamer: Raikou",
};

type Props = {
  visible: boolean;
  game: Game;
  choices: OakChoices;
  syncWithDex: boolean;
  independentCount: number;
  onClose: () => void;
  onUpdateChoices: (patch: Partial<OakChoices>) => void;
  onSetSyncWithDex: (sync: boolean) => void;
  onResetIndependent: () => void;
};

/** Modal for configuring branching single-cartridge POC choices and tracking mode. */
export function OakSetupModal({
  visible,
  game,
  choices,
  syncWithDex,
  independentCount,
  onClose,
  onUpdateChoices,
  onSetSyncWithDex,
  onResetIndependent,
}: Props) {
  const colors = useColors();
  const isKanto = game === "firered" || game === "leafgreen";
  const isEmerald = game === "emerald";
  const gameName = GAME_INFO[game].name;
  const starters = starterOptions(game);
  const fossils = fossilOptions(game);

  const handleReset = () => {
    confirmAction({
      title: `Reset ${gameName} Oak checklist?`,
      message: `Clears ${independentCount} checked Pokémon in your independent Oak checklist for ${gameName}. Your main Pokédex tracker is untouched.`,
      confirmLabel: "Reset",
      onConfirm: () => {
        onResetIndependent();
        onClose();
      },
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        className="flex-1 items-center justify-center px-4 py-8"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      >
        <Pressable
          onPress={onClose}
          aria-label="Close Oak Challenge setup"
          className="absolute inset-0"
        />
        <ModalCardMotion
          style={{ width: "100%", maxWidth: 420, maxHeight: "86%" }}
        >
          <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
            {/* Header */}
            <View className="flex-row items-center justify-between gap-3 px-4 pb-3 pt-4">
              <View className="flex-1 gap-0.5">
                <Text className="text-title font-bold text-ink">
                  {gameName} Run Setup
                </Text>
                <Text className="text-caption text-ink-muted">
                  Branching single-cartridge choices &amp; tracking mode
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                aria-label="Close setup"
                className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors.ink}
                  size={14}
                />
              </Pressable>
            </View>

            <Divider />

            <ScrollView contentContainerClassName="gap-5 p-4">
              {/* Starter */}
              <View className="gap-2">
                <View className="flex-row items-baseline justify-between">
                  <Label>Starter</Label>
                  {isKanto && (
                    <Text className="text-micro font-medium text-ink-subtle">
                      {FRLG_ROAMER_NOTE[choices.starter]}
                    </Text>
                  )}
                </View>
                <View className="flex-row gap-2">
                  {starters.map((opt) => {
                    const active = choices.starter === opt.value;
                    return (
                      <ChoiceTile
                        key={opt.value}
                        game={game}
                        pokemonId={opt.id}
                        label={opt.label}
                        active={active}
                        onPress={() => onUpdateChoices({ starter: opt.value })}
                      />
                    );
                  })}
                </View>
              </View>

              {/* Fossil */}
              <View className="gap-2">
                <Label>Fossil choice</Label>
                <View className="flex-row gap-2">
                  {fossils.map((opt) => {
                    const active = choices.fossil === opt.value;
                    return (
                      <ChoiceTile
                        key={opt.value}
                        game={game}
                        pokemonId={opt.id}
                        label={opt.label}
                        active={active}
                        onPress={() => onUpdateChoices({ fossil: opt.value })}
                      />
                    );
                  })}
                </View>
                {isEmerald && (
                  <Text className="text-micro text-ink-subtle">
                    Emerald lets you claim the other fossil in Desert Underpass
                    after the Elite Four.
                  </Text>
                )}
              </View>

              {/* FRLG: Fighting Dojo + Celadon Eevee */}
              {isKanto && (
                <>
                  <View className="gap-2">
                    <Label>Saffron Fighting Dojo</Label>
                    <View className="flex-row gap-2">
                      {DOJO_OPTIONS.map((opt) => (
                        <ChoiceTile
                          key={opt.value}
                          game={game}
                          pokemonId={opt.id}
                          label={opt.label}
                          active={choices.dojo === opt.value}
                          onPress={() => onUpdateChoices({ dojo: opt.value })}
                        />
                      ))}
                    </View>
                    <Text className="text-micro text-ink-subtle">
                      Post-Game breeding on Four Island unlocks Tyrogue and all
                      three Hitmons.
                    </Text>
                  </View>

                  <View className="gap-2">
                    <Label>Celadon Eevee evolution</Label>
                    <View className="flex-row gap-2">
                      {EEVEE_OPTIONS.map((opt) => (
                        <ChoiceTile
                          key={opt.value}
                          game={game}
                          pokemonId={opt.id}
                          label={opt.label}
                          active={choices.eevee === opt.value}
                          onPress={() => onUpdateChoices({ eevee: opt.value })}
                        />
                      ))}
                    </View>
                    <Text className="text-micro text-ink-subtle">
                      Post-Game breeding unlocks the remaining two Kanto
                      Eeveelutions.
                    </Text>
                  </View>
                </>
              )}

              {/* Emerald: Roaming Lati TV choice */}
              {isEmerald && (
                <View className="gap-2">
                  <Label>Post-Game TV choice</Label>
                  <View className="flex-row gap-2">
                    {LATI_OPTIONS.map((opt) => (
                      <ChoiceTile
                        key={opt.value}
                        game={game}
                        pokemonId={opt.id}
                        label={opt.label}
                        active={choices.latis === opt.value}
                        onPress={() => onUpdateChoices({ latis: opt.value })}
                      />
                    ))}
                  </View>
                </View>
              )}

              <Divider />

              {/* Sync with main Pokédex toggle */}
              <View className="flex-row items-center justify-between gap-3 rounded-tile bg-sunken/70 px-3.5 py-3">
                <View className="flex-1 gap-0.5">
                  <Text className="text-callout font-semibold text-ink">
                    Sync with Pokédex tracker
                  </Text>
                  <Text className="text-caption text-ink-subtle">
                    {syncWithDex
                      ? `Sharing your main ${gameName} Caught list.`
                      : `Off (default): independent Oak checklist for ${gameName}.`}
                  </Text>
                </View>
                <Switch
                  value={syncWithDex}
                  onValueChange={onSetSyncWithDex}
                  trackColor={{ false: colors.line, true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {!syncWithDex && independentCount > 0 && (
                <Pressable
                  onPress={handleReset}
                  role="button"
                  className="h-11 items-center justify-center rounded-tile bg-red-500/10 active:opacity-70"
                >
                  <Text className="text-callout font-semibold text-red-600 dark:text-red-400">
                    Reset {gameName} Oak checklist ({independentCount})
                  </Text>
                </Pressable>
              )}
            </ScrollView>

            <Divider />

            <View className="p-3.5">
              <Pressable
                onPress={onClose}
                role="button"
                className="h-11 items-center justify-center rounded-tile bg-accent active:opacity-80"
              >
                <Text className="text-body font-bold text-on-accent">Done</Text>
              </Pressable>
            </View>
          </View>
        </ModalCardMotion>
      </View>
    </Modal>
  );
}

function ChoiceTile({
  game,
  pokemonId,
  label,
  active,
  onPress,
}: {
  game: Game;
  pokemonId: number;
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      role="radio"
      aria-checked={active}
      className={`items-center gap-1 rounded-tile px-2 py-2.5 active:opacity-75 ${
        active ? "bg-accent/15" : "bg-sunken/70"
      }`}
      style={{
        flex: 1,
        flexBasis: 0,
        borderWidth: active ? 1.5 : 0,
        borderColor: active ? colors.accent : "transparent",
      }}
    >
      <Sprite id={pokemonId} size={44} game={game} />
      <Text
        className={`text-center text-micro font-bold ${
          active ? "text-accent" : "text-ink"
        }`}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}
