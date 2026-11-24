import { router } from "expo-router";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconButton } from "./ui";

/**
 * A tab's large title with the Settings button beside it. Tabs hide the
 * navigator's header, so this also keeps clear of the status bar.
 */
export function ScreenHeader({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Extra buttons, shown before the settings button. */
  actions?: ReactNode;
  /** Shown under the title, e.g. search and filters. */
  children?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View className="gap-4 px-4 pb-3" style={{ paddingTop: insets.top + 16 }}>
      <View className="flex-row items-center justify-between">
        <View className="flex-1">
          <Text className="text-display font-bold tracking-tight text-ink">
            {title}
          </Text>
          {subtitle && (
            <Text className="text-callout text-ink-muted">{subtitle}</Text>
          )}
        </View>
        <View className="flex-row items-center gap-2">
          {actions}
          <IconButton
            name={{ ios: "gearshape", android: "settings", web: "settings" }}
            label="Settings"
            onPress={() => router.push("/settings")}
          />
        </View>
      </View>
      {children}
    </View>
  );
}
