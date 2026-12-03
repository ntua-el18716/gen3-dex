import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";

import type { PokemonType } from "@/db/schema";
import { FILTERABLE_TYPES } from "@/lib/pokedex-filter";
import { typeColor } from "@/theme/colors";
import { useColors } from "@/theme/theme";

import { ModalCardMotion } from "./motion";
import { TypeDot, TypeIcon } from "./type-badge";
import { Divider } from "./ui";

type Slot = 0 | 1;

/**
 * Compact circular type-filter buttons that sit right beside the Search bar:
 * - Empty: one clean circle (tap to pick a type)
 * - 1 type: filled type circle + a "+" circle for an optional 2nd type
 * - 2 types: both vibrant type circles side by side
 *
 * Tapping either circle opens a fast, no-scroll visual modal with all 17 Gen 3
 * types and two live slot circles at the top.
 */
export function TypeFilterCircles({
  types,
  onChange,
}: {
  types: PokemonType[];
  onChange: (next: PokemonType[]) => void;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [slot, setSlot] = useState<Slot>(0);

  const openSlot = (target: Slot) => {
    setSlot(target);
    setOpen(true);
  };

  const first = types[0] ?? null;
  const second = types[1] ?? null;

  const pickType = (picked: PokemonType) => {
    // Tapping an already-chosen type clears it.
    if (first === picked) {
      onChange(second ? [second] : []);
      return;
    }
    if (second === picked) {
      onChange(first ? [first] : []);
      return;
    }

    if (slot === 0) {
      if (second) {
        onChange([picked, second]);
        setOpen(false);
      } else {
        onChange([picked]);
        // Ready for an optional 2nd type right away.
        setSlot(1);
      }
    } else {
      if (first) {
        onChange([first, picked]);
        // Both slots filled — close immediately for a fast 2-tap flow.
        setOpen(false);
      } else {
        onChange([picked]);
        setSlot(1);
      }
    }
  };

  const clearSlot = (target: Slot) => {
    if (target === 0) {
      onChange(second ? [second] : []);
      setSlot(0);
    } else {
      onChange(first ? [first] : []);
      setSlot(1);
    }
  };

  return (
    <>
      <View className="flex-row items-center gap-1.5">
        {/* Circle 1: always visible */}
        <Pressable
          onPress={() => openSlot(0)}
          role="button"
          aria-label={
            first ? `Type 1: ${first}. Tap to change.` : "Filter by type"
          }
          className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
          style={{
            backgroundColor: first ? typeColor(first) : colors.surface,
          }}
        >
          {first ? (
            <TypeIcon type={first} size={22} />
          ) : (
            <SymbolView
              name={{
                ios: "square.grid.2x2",
                android: "category",
                web: "category",
              }}
              tintColor={colors["ink-subtle"]}
              size={18}
            />
          )}
        </Pressable>

        {/* Circle 2: appears once Type 1 is picked, for instant dual-type */}
        {first && (
          <Pressable
            onPress={() => openSlot(1)}
            role="button"
            aria-label={
              second
                ? `Type 2: ${second}. Tap to change.`
                : "Add second type filter"
            }
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
            style={{
              backgroundColor: second ? typeColor(second) : colors.surface,
              borderWidth: second ? 0 : 1.5,
              borderStyle: second ? "solid" : "dashed",
              borderColor: colors.line,
            }}
          >
            {second ? (
              <TypeIcon type={second} size={22} />
            ) : (
              <SymbolView
                name={{ ios: "plus", android: "add", web: "add" }}
                tintColor={colors["ink-subtle"]}
                size={18}
              />
            )}
          </Pressable>
        )}
      </View>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View
          className="flex-1 items-center justify-center px-4 py-6"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
        >
          <Pressable
            onPress={() => setOpen(false)}
            aria-label="Close type filter"
            className="absolute inset-0"
          />
          <ModalCardMotion style={{ width: "100%", maxWidth: 380 }}>
            <View className="w-full overflow-hidden rounded-card bg-surface">
              {/* Header */}
              <View className="flex-row items-center justify-between px-4 py-3">
                <Text className="text-headline font-bold text-ink">
                  Filter by Type
                </Text>
                <View className="flex-row items-center gap-2">
                  {types.length > 0 && (
                    <Pressable
                      onPress={() => {
                        onChange([]);
                        setSlot(0);
                      }}
                      hitSlop={6}
                      className="rounded-full bg-sunken px-3 py-1.5 active:opacity-60"
                    >
                      <Text className="text-caption font-semibold text-ink-muted">
                        Clear
                      </Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={() => setOpen(false)}
                    hitSlop={6}
                    className="rounded-full bg-accent px-3.5 py-1.5 active:opacity-75"
                  >
                    <Text className="text-caption font-bold text-on-accent">
                      Done
                    </Text>
                  </Pressable>
                </View>
              </View>
              <Divider />

              {/* Two interactive slot circles */}
              <View className="flex-row items-center justify-center gap-5 px-4 py-3.5">
                <SlotCircle
                  label="Type 1"
                  type={first}
                  active={slot === 0}
                  onPress={() => setSlot(0)}
                  onClear={() => clearSlot(0)}
                />
                <Text className="text-body font-semibold text-ink-subtle">
                  +
                </Text>
                <SlotCircle
                  label="Type 2"
                  type={second}
                  active={slot === 1}
                  onPress={() => setSlot(1)}
                  onClear={() => clearSlot(1)}
                />
              </View>
              <Divider />

              {/* Compact 5-column circle grid: all 17 Gen 3 types at once, no scrolling */}
              <View className="flex-row flex-wrap justify-center gap-x-2 gap-y-2.5 px-3 py-3.5">
                {FILTERABLE_TYPES.map((type) => {
                  const selected = types.includes(type);
                  const bg = typeColor(type);
                  return (
                    <Pressable
                      key={type}
                      onPress={() => pickType(type)}
                      role="checkbox"
                      aria-checked={selected}
                      aria-label={type}
                      className="w-[62px] items-center gap-1 active:opacity-70"
                    >
                      <View
                        className="h-11 w-11 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: bg,
                          opacity: types.length === 0 || selected ? 1 : 0.72,
                          borderWidth: selected ? 2.5 : 0,
                          borderColor: selected ? colors.ink : "transparent",
                        }}
                      >
                        <TypeIcon type={type} size={22} />
                      </View>
                      <Text
                        numberOfLines={1}
                        className={`text-[11px] capitalize ${
                          selected
                            ? "font-bold text-ink"
                            : "font-medium text-ink-muted"
                        }`}
                      >
                        {type}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ModalCardMotion>
        </View>
      </Modal>
    </>
  );
}

function SlotCircle({
  label,
  type,
  active,
  onPress,
  onClear,
}: {
  label: string;
  type: PokemonType | null;
  active: boolean;
  onPress: () => void;
  onClear: () => void;
}) {
  const colors = useColors();
  return (
    <View className="items-center gap-1">
      <View className="relative">
        <Pressable
          onPress={onPress}
          className="h-12 w-12 items-center justify-center rounded-full active:opacity-75"
          style={{
            backgroundColor: type ? typeColor(type) : colors.sunken,
            borderWidth: active ? 2.5 : 1.5,
            borderStyle: type || active ? "solid" : "dashed",
            borderColor: active ? colors.accent : colors.line,
          }}
        >
          {type ? (
            <TypeDot type={type} size={36} />
          ) : (
            <Text className="text-caption font-semibold text-ink-subtle">
              ?
            </Text>
          )}
        </Pressable>
        {type && (
          <Pressable
            onPress={onClear}
            hitSlop={6}
            aria-label={`Clear ${label}`}
            className="absolute -right-1 -top-1 h-5 w-5 items-center justify-center rounded-full bg-ink active:opacity-70"
          >
            <SymbolView
              name={{ ios: "xmark", android: "close", web: "close" }}
              tintColor={colors.canvas}
              size={10}
            />
          </Pressable>
        )}
      </View>
      <Text
        className={`text-caption capitalize ${
          active ? "font-bold text-accent" : "font-medium text-ink-muted"
        }`}
      >
        {type ?? label}
      </Text>
    </View>
  );
}
