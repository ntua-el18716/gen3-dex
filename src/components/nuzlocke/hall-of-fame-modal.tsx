import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { Modal, Pressable, ScrollView, Share, Text, View } from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Divider, TABULAR, Tag } from "@/components/ui";
import type { PokemonListItem } from "@/db/queries";
import { GAME_INFO } from "@/lib/games";
import {
  boxedMembers,
  deadMembers,
  formatHallOfFameShare,
  partyMembers,
  type NuzlockeRun,
} from "@/lib/nuzlocke";
import { hexToRgb, mix } from "@/theme/colors";
import { useColors, usePalette } from "@/theme/theme";

const GOLD = "#E2B33C";

type Props = {
  visible: boolean;
  run: NuzlockeRun;
  pokemonById: ReadonlyMap<number, PokemonListItem>;
  onClose: () => void;
  onUpdateSnapshot: () => void;
};

/** Celebratory Gen 3 Hall of Fame modal displaying the champion squad, run stats, and fallen heroes. */
export function HallOfFameModal({
  visible,
  run,
  pokemonById,
  onClose,
  onUpdateSnapshot,
}: Props) {
  const colors = useColors();
  const { surface } = usePalette();
  const hof = run.hallOfFame;
  const party = partyMembers(run);
  const dead = deadMembers(run);
  const boxedCount = boxedMembers(run).length;

  const champions =
    hof?.champions ??
    party
      .filter((m) => m.pokemonId !== null)
      .map((m) => ({
        pokemonId: m.pokemonId!,
        nickname: m.nickname,
        locationName: m.locationName,
        shiny: m.shiny,
      }));

  const deaths = hof?.deaths ?? dead.length;
  const routesLogged = hof?.encountersLogged ?? run.encounters.length;
  const dateLabel = hof
    ? new Date(hof.inductedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Today";

  // Show an option to refresh the saved snapshot if the active party has changed.
  const partyChanged =
    Boolean(hof) &&
    party.length > 0 &&
    (party.length !== hof!.champions.length ||
      party.some(
        (m, idx) =>
          m.pokemonId !== hof!.champions[idx]?.pokemonId ||
          m.nickname !== hof!.champions[idx]?.nickname,
      ));

  const headerGradient = [
    mix(hexToRgb(GOLD), surface, 0.32),
    mix(hexToRgb(GOLD), surface, 0.06),
  ] as const;

  const handleShare = async () => {
    const message = formatHallOfFameShare(
      run,
      (id) => pokemonById.get(id)?.name ?? `#${id}`,
      GAME_INFO[run.game].name,
    );
    try {
      await Share.share({
        title: `${run.name} — Hall of Fame`,
        message,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View className="flex-1 items-center justify-center bg-black/55 px-4 py-8">
        <Pressable
          onPress={onClose}
          aria-label="Close Hall of Fame"
          className="absolute inset-0"
        />
        <ModalCardMotion
          style={{ width: "100%", maxWidth: 420, maxHeight: "88%" }}
        >
          <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
            {/* Gold Champion Header */}
            <View className="overflow-hidden">
              <LinearGradient
                colors={headerGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ position: "absolute", inset: 0 }}
              />
              <View className="flex-row items-start justify-between gap-3 px-4 pb-3.5 pt-4">
                <View className="flex-1 flex-row items-center gap-3">
                  <View
                    className="h-11 w-11 items-center justify-center rounded-full"
                    style={{ backgroundColor: GOLD }}
                  >
                    <SymbolView
                      name={{
                        ios: "crown.fill",
                        android: "workspace_premium",
                        web: "workspace_premium",
                      }}
                      tintColor="#181C26"
                      size={22}
                    />
                  </View>
                  <View className="flex-1 gap-0.5">
                    <Text className="text-micro font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      Hall of Fame · {dateLabel}
                    </Text>
                    <Text
                      className="text-title font-bold text-ink"
                      numberOfLines={1}
                    >
                      {run.name}
                    </Text>
                    <Text className="text-caption text-ink-muted">
                      Pokémon {GAME_INFO[run.game].name} Champion
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={onClose}
                  hitSlop={8}
                  aria-label="Close Hall of Fame"
                  className="h-8 w-8 items-center justify-center rounded-full bg-surface/80 active:opacity-70"
                >
                  <SymbolView
                    name={{ ios: "xmark", android: "close", web: "close" }}
                    tintColor={colors.ink}
                    size={14}
                  />
                </Pressable>
              </View>
            </View>

            <Divider />

            <ScrollView contentContainerClassName="gap-4 p-4">
              {/* Rules tags */}
              <View className="flex-row flex-wrap gap-1.5">
                {run.rules.hardcore && <Tag>Hardcore</Tag>}
                {run.rules.dupesClause && <Tag>Dupes Clause</Tag>}
                {run.rules.shinyClause && <Tag>Shiny Clause</Tag>}
              </View>

              {/* Champion Squad 2x3 Grid */}
              {champions.length === 0 ? (
                <View className="items-center gap-1 rounded-tile bg-sunken/70 p-5">
                  <Text className="text-callout font-semibold text-ink">
                    No Champions recorded yet
                  </Text>
                  <Text className="text-center text-caption text-ink-muted">
                    Add Pokémon to your Active Party and update your Hall of
                    Fame snapshot.
                  </Text>
                </View>
              ) : (
                <View className="gap-2">
                  {(() => {
                    const entries = champions.flatMap((champ, idx) => {
                      const sp = pokemonById.get(champ.pokemonId);
                      return sp ? [{ champ, sp, idx }] : [];
                    });
                    const rows: (typeof entries)[] = [];
                    for (let i = 0; i < entries.length; i += 2) {
                      rows.push(entries.slice(i, i + 2));
                    }
                    return rows.map((row, rowIdx) => (
                      <View key={rowIdx} className="flex-row gap-2">
                        {row.map(({ champ, sp, idx }) => (
                          <View
                            key={`${champ.pokemonId}-${idx}`}
                            className="items-center rounded-tile bg-sunken/70 p-2.5"
                            style={{ flex: 1, flexBasis: 0 }}
                          >
                            <View className="w-full flex-row items-center justify-between">
                              <View className="flex-row gap-1">
                                <TypeDot type={sp.type1} size={14} />
                                {sp.type2 && (
                                  <TypeDot type={sp.type2} size={14} />
                                )}
                              </View>
                              {champ.shiny && (
                                <SymbolView
                                  name={{
                                    ios: "sparkles",
                                    android: "auto_awesome",
                                    web: "auto_awesome",
                                  }}
                                  tintColor={GOLD}
                                  size={13}
                                />
                              )}
                            </View>
                            <Sprite
                              id={sp.id}
                              size={68}
                              game={run.game}
                              shiny={champ.shiny}
                            />
                            <Text
                              className="text-center text-callout font-bold text-ink"
                              numberOfLines={1}
                            >
                              {champ.nickname || sp.name}
                            </Text>
                            <Text
                              className="text-center text-micro text-ink-subtle"
                              numberOfLines={1}
                            >
                              {champ.nickname ? `${sp.name} · ` : ""}
                              {champ.locationName}
                            </Text>
                          </View>
                        ))}
                        {row.length === 1 && (
                          <View style={{ flex: 1, flexBasis: 0 }} />
                        )}
                      </View>
                    ));
                  })()}
                </View>
              )}

              {/* Run Summary Stats */}
              <View className="flex-row gap-2">
                <SummaryPill label="Champs" value={String(champions.length)} />
                <SummaryPill label="Fallen" value={String(deaths)} />
                <SummaryPill label="Routes" value={String(routesLogged)} />
                <SummaryPill label="Boxed" value={String(boxedCount)} />
              </View>

              {/* In Memoriam strip for fallen teammates */}
              {dead.length > 0 && (
                <View className="gap-2">
                  <Text className="text-caption font-semibold uppercase tracking-wide text-ink-subtle">
                    In Memoriam ({dead.length})
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {dead.map((enc) => {
                      const sp = enc.pokemonId
                        ? pokemonById.get(enc.pokemonId)
                        : undefined;
                      if (!sp) return null;
                      return (
                        <View
                          key={enc.locationId}
                          className="w-16 items-center rounded-tile bg-sunken/50 p-1.5"
                        >
                          <View style={{ opacity: 0.55 }}>
                            <Sprite
                              id={sp.id}
                              size={40}
                              game={run.game}
                              shiny={enc.shiny}
                            />
                          </View>
                          <Text
                            className="text-center text-[10px] font-medium text-ink-muted"
                            numberOfLines={1}
                          >
                            {enc.nickname || sp.name}
                          </Text>
                        </View>
                      );
                    })}
                  </ScrollView>
                </View>
              )}

              {partyChanged && (
                <Pressable
                  onPress={onUpdateSnapshot}
                  className="flex-row items-center justify-center gap-1.5 rounded-tile bg-sunken py-2 active:opacity-70"
                >
                  <SymbolView
                    name={{
                      ios: "arrow.clockwise",
                      android: "refresh",
                      web: "refresh",
                    }}
                    tintColor={colors.ink}
                    size={14}
                  />
                  <Text className="text-caption font-semibold text-ink">
                    Update snapshot with current party
                  </Text>
                </Pressable>
              )}

              {/* Footer actions */}
              <View className="flex-row gap-2.5 pt-1">
                <Pressable
                  onPress={handleShare}
                  className="flex-1 flex-row items-center justify-center gap-2 rounded-tile py-2.5 active:opacity-80"
                  style={{ backgroundColor: GOLD }}
                >
                  <SymbolView
                    name={{
                      ios: "square.and.arrow.up",
                      android: "share",
                      web: "share",
                    }}
                    tintColor="#181C26"
                    size={16}
                  />
                  <Text className="text-callout font-bold text-[#181C26]">
                    Share Victory
                  </Text>
                </Pressable>
                <Pressable
                  onPress={onClose}
                  className="rounded-tile bg-sunken px-5 py-2.5 active:opacity-70"
                >
                  <Text className="text-callout font-semibold text-ink">
                    Done
                  </Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </ModalCardMotion>
      </View>
    </Modal>
  );
}

function SummaryPill({ label, value }: { label: string; value: string }) {
  return (
    <View
      style={{ flex: 1, flexBasis: 0 }}
      className="items-center rounded-tile bg-sunken/70 py-2"
    >
      <Text className="text-callout font-bold text-ink" style={TABULAR}>
        {value}
      </Text>
      <Text className="text-micro text-ink-subtle">{label}</Text>
    </View>
  );
}
