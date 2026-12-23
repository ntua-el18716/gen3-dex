import { Text, View } from "react-native";

import { GamePicker } from "@/components/game-picker";
import { Card, Segmented } from "@/components/ui";
import { useAppSettings, type GamePickerStyle } from "@/state/app-settings";

const OPTIONS: { value: GamePickerStyle; label: string }[] = [
  { value: "menu", label: "Menu" },
  { value: "buttons", label: "Buttons" },
];

/** Settings: how the game picker looks, with the picker itself to try it. */
export function GamePickerSetting() {
  const { gamePicker, setGamePicker } = useAppSettings();
  return (
    <Card className="gap-3 p-4">
      <View className="gap-1">
        <Text className="text-body font-semibold text-ink">Game picker</Text>
        <Text className="text-caption text-ink-subtle">
          One button that opens a menu, or a row with a button for each game.
        </Text>
      </View>
      <Segmented
        options={OPTIONS}
        value={gamePicker}
        onChange={setGamePicker}
        fill
      />
      <View className="gap-1.5">
        <Text className="text-caption text-ink-subtle">Try it:</Text>
        <View className="rounded-card bg-canvas p-2">
          <GamePicker />
        </View>
      </View>
    </Card>
  );
}
