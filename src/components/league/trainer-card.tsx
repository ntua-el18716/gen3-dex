import { Link } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { Fragment, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import { ExpandReveal, ScalePressable } from "@/components/motion";
import { MoveChip } from "@/components/move-chip";
import { ItemLink } from "@/components/reference/item-link";
import { Sprite } from "@/components/sprite";
import { TrainerPic } from "@/components/trainer-pic";
import { TypeDot } from "@/components/type-badge";
import { Segmented, TABULAR } from "@/components/ui";
import type { TrainerTeam } from "@/db/league-queries";
import type { LeagueSection, LeagueTrainer } from "@/lib/league";
import { hexToRgb, mix, typeColor } from "@/theme/colors";
import { useCurrentGame } from "@/state/current-game";
import { useColors, usePalette } from "@/theme/theme";

/** The Champion's card is gold, whatever their type. */
const CHAMPION_GOLD = "#E2B33C";

/**
 * One League trainer: who, where, and their team as a sprite strip. Tap to
 * see each Pokémon's level, held item and moves. Rematch teams switch with
 * the control under the name.
 */
export function TrainerCard({
  entry,
  kind,
  pick,
  initialOpen = false,
  highlighted = false,
}: {
  entry: LeagueTrainer;
  kind: LeagueSection["kind"];
  /** The team for a variant (rival battles: the one for your starter). */
  pick: (keys: string[]) => TrainerTeam | undefined;
  /** Start expanded (e.g. when jumping straight to this boss from Nuzlocke). */
  initialOpen?: boolean;
  /** Emphasise the card border when navigated to directly. */
  highlighted?: boolean;
}) {
  const colors = useColors();
  const { surface, accent } = usePalette();
  const { game } = useCurrentGame();
  const [variant, setVariant] = useState(0);
  const [open, setOpen] = useState(initialOpen);
  const trainer = pick(entry.variants[variant]?.keys ?? []);
  if (!trainer) return null;

  const tintHex =
    kind === "champion"
      ? CHAMPION_GOLD
      : entry.type
        ? typeColor(entry.type)
        : null;
  const tintRgb = tintHex ? hexToRgb(tintHex) : accent;
  const gradient = [
    mix(tintRgb, surface, 0.2),
    mix(tintRgb, surface, 0.05),
  ] as const;

  return (
    <Animated.View layout={LinearTransition.duration(200)}>
      <ScalePressable
        scaleTo={0.985}
        onPress={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <View
          className={`overflow-hidden rounded-card ${highlighted ? "border-2 border-accent" : ""}`}
        >
          <LinearGradient
            colors={gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.4 }}
            style={{ position: "absolute", inset: 0 }}
          />
          <View className="gap-3.5 p-4">
            <View className="flex-row items-center gap-3">
              {/* The trainer as the game draws them, with their speciality. */}
              <View className="h-20 w-20 items-center justify-center">
                <View
                  className="absolute h-16 w-16 rounded-full"
                  style={{
                    backgroundColor: mix(tintRgb, surface, 0.3),
                  }}
                />
                <TrainerPic game={game} trainerKey={trainer.key} size={80} />
                {(entry.type || kind === "champion") && (
                  <View className="absolute bottom-0 right-0">
                    {entry.type ? (
                      <TypeDot type={entry.type} size={24} />
                    ) : (
                      <View
                        className="h-6 w-6 items-center justify-center rounded-full"
                        style={{ backgroundColor: CHAMPION_GOLD }}
                      >
                        <SymbolView
                          name={{
                            ios: "crown.fill",
                            android: "workspace_premium",
                            web: "workspace_premium",
                          }}
                          tintColor="#181C26"
                          size={14}
                        />
                      </View>
                    )}
                  </View>
                )}
              </View>
              <View className="flex-1">
                <Text
                  className="text-headline font-bold text-ink"
                  numberOfLines={1}
                >
                  {kind === "rival" && entry.detail
                    ? entry.detail
                    : trainer.name}
                </Text>
                <Text className="text-callout text-ink-muted" numberOfLines={2}>
                  {[entry.place, kind === "rival" ? null : entry.detail]
                    .filter(Boolean)
                    .join(" · ")}
                  {trainer.isDouble ? " · Double battle" : ""}
                </Text>
              </View>
              <SymbolView
                name={{
                  ios: open ? "chevron.up" : "chevron.down",
                  android: open ? "expand_less" : "expand_more",
                  web: open ? "expand_less" : "expand_more",
                }}
                tintColor={colors["ink-subtle"]}
                size={22}
              />
            </View>

            {entry.variants.length > 1 && (
              <Segmented
                options={entry.variants.map((v, i) => ({
                  value: i,
                  label: v.label,
                }))}
                value={variant}
                onChange={setVariant}
                fill
                small
              />
            )}

            {!open ? (
              <View className="flex-row flex-wrap gap-1">
                {trainer.team.map((m) => (
                  <View key={m.slot} className="w-[52px] items-center gap-0.5">
                    <Sprite id={m.pokemonId} size={48} />
                    <Text
                      className="text-micro font-medium text-ink-muted"
                      style={TABULAR}
                    >
                      Lv {m.level}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              <ExpandReveal>
                <View className="gap-2">
                  {trainer.items.length > 0 && (
                    <View className="flex-row flex-wrap items-center gap-1 rounded-tile bg-surface/75 px-3 py-2">
                      <Text className="text-caption font-semibold text-ink-muted">
                        Uses in battle:
                      </Text>
                      <Text className="text-caption text-ink">
                        {trainer.items.map((bag, i) => (
                          <Fragment key={bag.id}>
                            {i > 0 && ", "}
                            {bag.count > 1 ? `${bag.count}× ` : ""}
                            <ItemLink id={bag.id} name={bag.name} />
                          </Fragment>
                        ))}
                      </Text>
                    </View>
                  )}
                  {trainer.team.map((m) => (
                    <TeamMember key={m.slot} mon={m} />
                  ))}
                </View>
              </ExpandReveal>
            )}
          </View>
        </View>
      </ScalePressable>
    </Animated.View>
  );
}

/** A team member in full: sprite, types, level, item, moves. */
function TeamMember({ mon }: { mon: TrainerTeam["team"][number] }) {
  const rows: number[][] = [];
  for (let i = 0; i < mon.moves.length; i += 2) {
    rows.push(i + 1 < mon.moves.length ? [i, i + 1] : [i]);
  }
  return (
    <View className="gap-2.5 rounded-tile border border-line/60 bg-surface/85 p-3">
      <View className="flex-row items-center gap-3">
        <Link
          href={{ pathname: "/pokemon/[id]", params: { id: mon.pokemonId } }}
          asChild
        >
          <Pressable className="items-center active:opacity-70" hitSlop={4}>
            <Sprite id={mon.pokemonId} size={56} />
          </Pressable>
        </Link>
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text
              className="flex-shrink text-body font-bold text-ink"
              numberOfLines={1}
            >
              {mon.name}
            </Text>
            <Text
              className="text-caption font-medium text-ink-muted"
              style={TABULAR}
            >
              Lv {mon.level}
            </Text>
            <View className="ml-auto flex-row gap-1">
              <TypeDot type={mon.type1} size={20} />
              {mon.type2 && <TypeDot type={mon.type2} size={20} />}
            </View>
          </View>
          {mon.item && (
            <Text className="text-caption text-ink-muted">
              Holds <ItemLink id={mon.itemId} name={mon.item} />
            </Text>
          )}
        </View>
      </View>
      <View className="gap-1.5">
        {rows.map((pair, r) => (
          <View key={r} className="flex-row gap-1.5">
            {pair.map((i) => (
              <View
                key={`${mon.moves[i]}-${i}`}
                style={{ flex: 1, flexBasis: 0 }}
              >
                <MoveChip
                  id={mon.moveIds[i]}
                  name={mon.moves[i]!}
                  type={mon.moveTypes[i]}
                  fill
                />
              </View>
            ))}
            {pair.length === 1 && <View style={{ flex: 1, flexBasis: 0 }} />}
          </View>
        ))}
      </View>
    </View>
  );
}
