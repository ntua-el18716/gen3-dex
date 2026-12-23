import { Image, Platform, View, type ImageStyle } from "react-native";

import { itemIcons } from "@/generated/item-icons";

const PIXELATED =
  Platform.OS === "web"
    ? ({ imageRendering: "pixelated" } as unknown as ImageStyle)
    : null;

/** A game item icon (stored enlarged so it stays crisp; `npm run item-icons`). */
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
      // Android fades every image in over 300 ms; these are local files.
      fadeDuration={0}
      source={source}
      style={[{ width: size, height: size }, PIXELATED]}
      accessibilityIgnoresInvertColors
    />
  );
}
