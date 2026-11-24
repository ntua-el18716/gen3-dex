import { Image, Platform, View, type ImageStyle } from "react-native";

import { itemIcons } from "@/generated/item-icons";

const PIXELATED =
  Platform.OS === "web"
    ? ({ imageRendering: "pixelated" } as unknown as ImageStyle)
    : null;

/** A Gen 3 item icon (24×24 stored at 4× for crisp rendering on Android). */
export function ItemIcon({
  id,
  size = 28,
}: {
  id: number | null | undefined;
  size?: number;
}) {
  const source = id != null ? itemIcons[id] : undefined;
  if (!source) return <View style={{ width: size, height: size }} />;
  return (
    <Image
      source={source}
      style={[{ width: size, height: size }, PIXELATED]}
      accessibilityIgnoresInvertColors
    />
  );
}
