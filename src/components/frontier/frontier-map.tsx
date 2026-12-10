import { SymbolView } from "expo-symbols";
import { useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  Text,
  View,
  type ImageStyle,
} from "react-native";

import type { FrontierFacility } from "@/db/schema";
import { FRONTIER_MAP_IMAGE } from "@/generated/frontier-map-image";
import { facilityInfo } from "@/lib/frontier-facilities";
import {
  FRONTIER_MAP_LANDMARKS,
  FRONTIER_MAP_SIZE,
  landmarkLabelAlign,
  nearestFrontierLandmark,
} from "@/lib/frontier-map";
import type { FrontierSymbolsState } from "@/lib/frontier-symbols";

import { SymbolMedal } from "./symbol-medal";

const PIXELATED =
  Platform.OS === "web"
    ? ({ imageRendering: "pixelated" } as unknown as ImageStyle)
    : null;

const ASPECT_RATIO = FRONTIER_MAP_SIZE.width / FRONTIER_MAP_SIZE.height;

/**
 * Interactive Battle Frontier island map from Pokémon Emerald's Frontier Pass.
 * Pins display each facility's official GBA Frontier Symbol medal (dimmed when
 * unearned, gleaming Silver or Gold once earned).
 */
export function FrontierMap({
  selected,
  symbols,
  onSelect,
  onOpen,
}: {
  selected: FrontierFacility | null;
  symbols: FrontierSymbolsState;
  onSelect: (facility: FrontierFacility) => void;
  onOpen?: (facility: FrontierFacility) => void;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [showLabels, setShowLabels] = useState(true);

  const handleMapTap = (locationX: number, locationY: number) => {
    if (size.width <= 0 || size.height <= 0) return;
    const px = (locationX / size.width) * FRONTIER_MAP_SIZE.width;
    const py = (locationY / size.height) * FRONTIER_MAP_SIZE.height;
    const hit = nearestFrontierLandmark(px, py);
    if (!hit) return;
    if (selected === hit.key && onOpen) onOpen(hit.key);
    else onSelect(hit.key);
  };

  return (
    <View
      onLayout={(e) => {
        const { width } = e.nativeEvent.layout;
        if (width > 0) {
          setSize({ width, height: width / ASPECT_RATIO });
        }
      }}
      className="relative overflow-hidden bg-sunken"
      style={{ aspectRatio: ASPECT_RATIO }}
    >
      <Pressable
        onPress={(e) =>
          handleMapTap(e.nativeEvent.locationX, e.nativeEvent.locationY)
        }
        accessibilityLabel="Battle Frontier map"
        className="h-full w-full"
      >
        <Image
          source={FRONTIER_MAP_IMAGE}
          style={[{ width: "100%", height: "100%" }, PIXELATED]}
          resizeMode="stretch"
          accessibilityIgnoresInvertColors
        />
      </Pressable>

      {size.width > 0 &&
        FRONTIER_MAP_LANDMARKS.map((landmark) => {
          const info = facilityInfo(landmark.key);
          if (!info) return null;
          const tier = symbols[landmark.key];
          const isSelected = selected === landmark.key;
          const left = (landmark.x / FRONTIER_MAP_SIZE.width) * size.width;
          const top = (landmark.y / FRONTIER_MAP_SIZE.height) * size.height;
          const pinSize = isSelected ? 36 : 30;
          const align = landmarkLabelAlign(landmark);

          const labelContainerStyle =
            align === "left"
              ? {
                  left: Math.max(4, left - pinSize / 2),
                  alignItems: "flex-start" as const,
                }
              : align === "right"
                ? {
                    right: Math.max(4, size.width - left - pinSize / 2),
                    alignItems: "flex-end" as const,
                  }
                : {
                    left: left - 44,
                    width: 88,
                    alignItems: "center" as const,
                  };

          const ringColor =
            tier === "gold"
              ? "#FACC15"
              : tier === "silver"
                ? "#E2E8F0"
                : isSelected
                  ? "#FFFFFF"
                  : "rgba(255,255,255,0.6)";

          return (
            <View
              key={landmark.key}
              pointerEvents="box-none"
              style={{
                position: "absolute",
                inset: 0,
                zIndex: isSelected ? 20 : 10,
              }}
            >
              <Pressable
                onPress={() => {
                  if (isSelected && onOpen) onOpen(landmark.key);
                  else onSelect(landmark.key);
                }}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`${info.name}, ${info.symbol} (${tier})`}
                accessibilityState={{ selected: isSelected }}
                style={{
                  position: "absolute",
                  left: left - pinSize / 2,
                  top: top - pinSize / 2,
                  width: pinSize,
                  height: pinSize,
                  borderRadius: pinSize / 2,
                  backgroundColor:
                    tier === "none"
                      ? "rgba(15, 23, 42, 0.72)"
                      : "rgba(15, 23, 42, 0.88)",
                  borderWidth: isSelected ? 2.5 : 1.5,
                  borderColor: ringColor,
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: isSelected
                    ? "0 0 0 2px rgba(0,0,0,0.65), 0 2px 6px rgba(0,0,0,0.5)"
                    : "0 1px 4px rgba(0,0,0,0.55)",
                }}
              >
                <SymbolMedal
                  facility={landmark.key}
                  tier={tier}
                  size={isSelected ? 26 : 21}
                />
              </Pressable>

              {(showLabels || isSelected) && (
                <View
                  pointerEvents="none"
                  style={[
                    {
                      position: "absolute",
                      top: top + pinSize / 2 + 2,
                    },
                    labelContainerStyle,
                  ]}
                >
                  <View
                    style={{
                      paddingHorizontal: 5,
                      paddingVertical: 1.5,
                      borderRadius: 6,
                      backgroundColor: isSelected
                        ? info.color
                        : "rgba(15, 23, 42, 0.82)",
                      borderWidth: isSelected ? 1 : 0,
                      borderColor: "#FFFFFF",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.45)",
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        color: "#FFFFFF",
                        fontSize: 10,
                        lineHeight: 12,
                        fontWeight: isSelected ? "700" : "600",
                      }}
                    >
                      {info.shortName}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          );
        })}

      {/* Toggle label pills to inspect the raw GBA pixel-art island. */}
      <Pressable
        onPress={() => setShowLabels((v) => !v)}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={
          showLabels ? "Hide facility labels" : "Show facility labels"
        }
        className="absolute bottom-2 left-2 flex-row items-center gap-1 rounded-full px-2.5 py-1 active:opacity-70"
        style={{
          backgroundColor: "rgba(15, 23, 42, 0.72)",
          zIndex: 30,
        }}
      >
        <SymbolView
          name={{
            ios: showLabels ? "tag.fill" : "tag",
            android: showLabels ? "label" : "label_off",
            web: showLabels ? "label" : "label_off",
          }}
          tintColor="#FFFFFF"
          size={12}
        />
        <Text className="text-[11px] font-semibold text-white">
          {showLabels ? "Labels" : "Map only"}
        </Text>
      </Pressable>
    </View>
  );
}
