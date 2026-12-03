import { Alert, Platform } from "react-native";

/**
 * Cross-platform destructive confirmation dialog.
 * Uses native Alert.alert on iOS/Android and window.confirm on web
 * (where React Native Web's Alert.alert is a no-op).
 */
export function confirmAction(options: {
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  const { title, message, confirmLabel = "Delete", onConfirm } = options;
  if (Platform.OS === "web") {
    if (
      typeof window !== "undefined" &&
      window.confirm(`${title}\n\n${message}`)
    ) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: "destructive", onPress: onConfirm },
  ]);
}
