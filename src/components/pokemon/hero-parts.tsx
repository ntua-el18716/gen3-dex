import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import { IconButton } from "@/components/ui";
import { useColors } from "@/theme/theme";

/** Height of the section tabs under the header. */
export const TAB_BAR_HEIGHT = 44;

export function BackButton() {
  return (
    <IconButton
      name={{ ios: "chevron.left", android: "arrow_back", web: "arrow_back" }}
      label="Back"
      onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      translucent
    />
  );
}

export function ShinyToggle({
  shiny,
  onPress,
}: {
  shiny: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      // aria-* props work on native and, unlike accessibilityState, reach
      // the HTML on web.
      role="switch"
      aria-checked={shiny}
      aria-label="Shiny"
      hitSlop={8}
      className={`h-9 flex-row items-center gap-1.5 rounded-full pl-3 pr-3.5 active:opacity-60 ${shiny ? "bg-accent" : "bg-surface/75"}`}
    >
      <SymbolView
        name={{ ios: "sparkles", android: "auto_awesome", web: "auto_awesome" }}
        tintColor={shiny ? colors["on-accent"] : colors.ink}
        size={16}
      />
      <Text
        className={`text-callout font-semibold ${shiny ? "text-on-accent" : "text-ink"}`}
      >
        Shiny
      </Text>
    </Pressable>
  );
}

/** Section tabs; the underline follows the pager as you swipe. */
export function TabBar({
  tabs,
  index,
  goTo,
  pagerX,
  width,
  top,
}: {
  tabs: string[];
  index: number;
  goTo: (index: number) => void;
  pagerX: SharedValue<number>;
  width: number;
  top: number;
}) {
  const colors = useColors();
  const tabWidth = (width - 16) / tabs.length;
  const underline = useAnimatedStyle(() => ({
    transform: [{ translateX: (pagerX.get() / width) * tabWidth }],
  }));
  return (
    <View
      className="absolute left-0 right-0 flex-row border-b border-line bg-canvas px-2"
      style={{ top, height: TAB_BAR_HEIGHT }}
    >
      {tabs.map((title, i) => (
        <Pressable
          key={title}
          onPress={() => goTo(i)}
          role="tab"
          aria-selected={i === index}
          className="flex-1 items-center justify-center"
        >
          <Text
            numberOfLines={1}
            className={`text-callout font-semibold ${i === index ? "text-ink" : "text-ink-subtle"}`}
          >
            {title}
          </Text>
        </Pressable>
      ))}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            bottom: 0,
            height: 2,
            borderRadius: 2,
            backgroundColor: colors.accent,
          },
          { left: 8 + tabWidth * 0.25, width: tabWidth * 0.5 },
          underline,
        ]}
      />
    </View>
  );
}
