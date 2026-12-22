import { LinearGradient } from "expo-linear-gradient";
import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Platform,
  Pressable,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import {
  GestureDetector,
  ScrollView,
  usePanGesture,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { SPRING_SNAPPY } from "@/components/motion";
import { PokeballMark } from "@/components/pokeball-mark";
import { useTypeGradient } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { TypeBadge, TypeDot } from "@/components/type-badge";
import {
  Card,
  Divider,
  Field,
  Label,
  SectionTitle,
  Segmented,
  Stepper,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import { getTeamDetails, type TeamMemberDetail } from "@/db/team-queries";
import { confirmAction } from "@/lib/confirm";
import { hiddenPower } from "@/lib/damage";
import { DISPLAY_STATS, natureTone, STAT_NAME } from "@/lib/stat-labels";
import { natureEffect } from "@/lib/team-labels";
import {
  clampLevel,
  evTotal,
  MAX_EV_TOTAL,
  MAX_MOVES,
  withEv,
  withIv,
  withoutMove,
  type Team,
  type TeamMember,
} from "@/lib/teams";
import { hexToRgb, mix, typeColor } from "@/theme/colors";
import { useTeam, useTeams } from "@/state/teams";
import { useColors, usePalette } from "@/theme/theme";

/** One Pokémon of a team: level, ability, nature, item, moves, EVs and IVs. */
export default function MemberScreen() {
  const { id, slot: slotParam } = useLocalSearchParams<{
    id: string;
    slot: string;
  }>();
  const slot = Number(slotParam);
  const db = useDb();
  const team = useTeam(id);
  const member = team?.members[slot];
  const detail = useMemo(
    () => (team ? (getTeamDetails(db, team)[slot] ?? null) : null),
    [db, team, slot],
  );

  if (!team || !member || !detail) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Pokémon" }} />
        <Text className="text-body text-ink-muted">
          This Pokémon is no longer on the team.
        </Text>
      </View>
    );
  }
  return <Editor team={team} slot={slot} member={member} detail={detail} />;
}

function Editor({
  team,
  slot,
  member,
  detail,
}: {
  team: Team;
  slot: number;
  member: TeamMember;
  detail: TeamMemberDetail;
}) {
  const colors = useColors();
  const { surface } = usePalette();
  const { updateTeam, removeMember } = useTeams();
  const [movingMove, setMovingMove] = useState<number | null>(null);
  const [draggingMove, setDraggingMove] = useState(false);
  const moveActive = useSharedValue(-1);
  const moveHover = useSharedValue(-1);
  const moveLifted = useSharedValue(false);
  const moveDragX = useSharedValue(0);
  const moveDragY = useSharedValue(0);
  const moveRectsRef = useRef<MoveRect[]>([]);
  const moveRects = useSharedValue<MoveRect[]>([]);
  const pendingMoveDrop = useRef(false);

  // Clear drag transforms in the exact same commit frame React renders the new
  // move order, so swapped tiles never flash or spring backward on drop.
  useLayoutEffect(() => {
    if (!pendingMoveDrop.current) return;
    pendingMoveDrop.current = false;
    moveActive.set(-1);
    moveHover.set(-1);
    moveLifted.set(false);
    moveDragX.set(0);
    moveDragY.set(0);
    setDraggingMove(false);
  }, [member.moveIds, moveActive, moveHover, moveLifted, moveDragX, moveDragY]);

  const updateMoveRect = (idx: number, rect: MoveRect) => {
    moveRectsRef.current[idx] = rect;
    moveRectsRef.current.length = detail.moves.length;
    moveRects.set([...moveRectsRef.current]);
  };
  const gradient = useTypeGradient({
    id: member.pokemonId,
    type1: detail.type1,
    type2: detail.type2,
  });

  const change = (edit: (member: TeamMember) => TeamMember) =>
    updateTeam(team.id, (t) => ({
      ...t,
      members: t.members.map((m, i) => (i === slot ? edit(m) : m)),
    }));
  const swapMoves = (a: number, b: number) => {
    if (a === b) return;
    change((m) => {
      if (a < 0 || b < 0 || a >= m.moveIds.length || b >= m.moveIds.length)
        return m;
      const next = [...m.moveIds];
      const temp = next[a]!;
      next[a] = next[b]!;
      next[b] = temp;
      return { ...m, moveIds: next };
    });
  };
  const activeMovingMove =
    movingMove !== null && movingMove < detail.moves.length ? movingMove : null;
  const pick = (field: string, index?: number) =>
    ({
      pathname: "/teams/[id]/pick",
      params: {
        id: team.id,
        field,
        slot,
        ...(index !== undefined && { index }),
      },
    }) as const;
  const used = evTotal(member.evs);
  // Bars share one scale per level, so stats compare at a glance.
  const barScale = member.level * 3.6 + 20;

  return (
    <ScrollView
      scrollEnabled={!draggingMove}
      contentContainerClassName="gap-6 px-4 pb-12 pt-2"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: detail.name }} />

      {/* The Pokémon, in its own colours. */}
      <View className="items-center overflow-hidden rounded-card pb-5 pt-3">
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: "absolute", inset: 0 }}
        />
        <PokeballMark
          size={200}
          opacity={0.05}
          style={{ position: "absolute", top: -24 }}
        />
        <Link href={pick("species")} asChild>
          <Pressable
            role="button"
            hitSlop={8}
            className="absolute right-3 top-3 h-9 flex-row items-center gap-1.5 rounded-full bg-surface/70 pl-2.5 pr-3.5 active:opacity-60"
          >
            <SymbolView
              name={{
                ios: "arrow.left.arrow.right",
                android: "swap_horiz",
                web: "swap_horiz",
              }}
              tintColor={colors.ink}
              size={16}
            />
            <Text className="text-callout font-semibold text-ink">Change</Text>
          </Pressable>
        </Link>
        <Sprite id={member.pokemonId} size={128} game={team.game} />
        <Text className="text-title font-bold tracking-tight text-ink">
          {detail.name}
        </Text>
        <View className="mt-2 flex-row gap-1.5">
          <TypeBadge type={detail.type1} small />
          {detail.type2 && <TypeBadge type={detail.type2} small />}
        </View>
      </View>

      <Card>
        <View className="gap-5 p-4">
          <Stepper
            label="Level"
            value={member.level}
            min={1}
            max={100}
            big={10}
            onChange={(level) =>
              change((m) => ({ ...m, level: clampLevel(level) }))
            }
          />
          {detail.abilities.length > 1 && (
            <Field label="Ability">
              <Segmented
                options={detail.abilities.map((a) => ({
                  value: a.id,
                  label: a.name,
                }))}
                value={member.abilityId}
                onChange={(abilityId) => change((m) => ({ ...m, abilityId }))}
                fill
              />
            </Field>
          )}
        </View>
        <Divider className="ml-4" />
        {detail.abilities.length === 1 && (
          <>
            <Row label="Ability" value={detail.abilities[0]!.name} />
            <Divider className="ml-4" />
          </>
        )}
        <Link href={pick("nature")} asChild>
          <Pressable className="active:bg-sunken">
            <Row
              label="Nature"
              value={detail.nature.name}
              note={natureEffect(detail.nature)}
              chevron
            />
          </Pressable>
        </Link>
        <Divider className="ml-4" />
        <Link href={pick("item")} asChild>
          <Pressable className="active:bg-sunken">
            <Row label="Held item" value={detail.itemName ?? "None"} chevron />
          </Pressable>
        </Link>
      </Card>

      <View className="gap-2">
        <SectionTitle
          action={
            <Text className="text-callout text-ink-subtle" style={TABULAR}>
              {detail.moves.length} of {MAX_MOVES}
            </Text>
          }
        >
          Moves
        </SectionTitle>
        {activeMovingMove !== null && detail.moves[activeMovingMove] && (
          <View className="flex-row items-center justify-between gap-2 rounded-tile border border-accent/40 bg-surface px-3 py-2">
            <Text
              className="flex-1 text-caption font-semibold text-ink"
              numberOfLines={1}
            >
              Moving {detail.moves[activeMovingMove]!.name} · tap another move
              to swap
            </Text>
            <Pressable
              onPress={() => setMovingMove(null)}
              className="h-7 items-center justify-center rounded-full bg-accent px-3 active:opacity-70"
            >
              <Text className="text-micro font-bold text-on-accent">Done</Text>
            </Pressable>
          </View>
        )}
        {/* Always four tiles: the moves, then the empty slots. */}
        <View className="flex-row flex-wrap justify-between gap-y-2">
          {Array.from({ length: MAX_MOVES }, (_, i) => {
            const move = detail.moves[i];
            if (!move) {
              return (
                <Link key={i} href={pick("move", detail.moves.length)} asChild>
                  <Pressable
                    role="button"
                    aria-label="Add a move"
                    className="h-14 w-[48.8%] flex-row items-center justify-center gap-1.5 rounded-tile border border-dashed border-ink-subtle/50 active:opacity-60"
                  >
                    <SymbolView
                      name={{ ios: "plus", android: "add", web: "add" }}
                      tintColor={colors["ink-muted"]}
                      size={18}
                    />
                    <Text className="text-callout font-semibold text-ink-muted">
                      Add move
                    </Text>
                  </Pressable>
                </Link>
              );
            }
            return (
              <DraggableMoveTile
                key={i}
                index={i}
                move={move}
                moveCount={detail.moves.length}
                surface={surface}
                selected={activeMovingMove === i}
                tapSwapActive={activeMovingMove !== null}
                pickHref={pick("move", i)}
                active={moveActive}
                hover={moveHover}
                lifted={moveLifted}
                dragX={moveDragX}
                dragY={moveDragY}
                rects={moveRects}
                onLayoutRect={(rect) => updateMoveRect(i, rect)}
                onDragStart={() => {
                  setMovingMove(null);
                  setDraggingMove(true);
                  if (Platform.OS !== "web") Vibration.vibrate(15);
                }}
                onDragEnd={() => {
                  if (!pendingMoveDrop.current) setDraggingMove(false);
                }}
                onSwap={(a, b) => {
                  pendingMoveDrop.current = true;
                  swapMoves(a, b);
                }}
                onHoldFallback={(idx) => setMovingMove(idx)}
                onTapSwap={() => {
                  if (activeMovingMove !== null && activeMovingMove !== i) {
                    swapMoves(activeMovingMove, i);
                  }
                  setMovingMove(null);
                }}
                onRemove={() => {
                  setMovingMove(null);
                  change((m) => withoutMove(m, i));
                }}
              />
            );
          })}
        </View>
        {detail.moves.length > 1 && activeMovingMove === null && (
          <Text className="px-1 text-micro text-ink-subtle">
            Hold and drag a move to reorder.
          </Text>
        )}
      </View>

      <View className="gap-2">
        <SectionTitle
          action={
            <Text className="text-callout text-ink-subtle" style={TABULAR}>
              Lv {member.level}
            </Text>
          }
        >
          Stats
        </SectionTitle>
        <Card className="gap-3 p-4">
          {/* How much of the 510 EVs is spent. */}
          <View className="gap-1.5">
            <View className="flex-row justify-between">
              <Label>EVs used</Label>
              <Text
                className="text-caption font-semibold text-ink"
                style={TABULAR}
              >
                {used} / {MAX_EV_TOTAL}
              </Text>
            </View>
            <View className="h-1.5 overflow-hidden rounded-full bg-sunken">
              <View
                className="h-full rounded-full bg-accent"
                style={{ width: `${(used / MAX_EV_TOTAL) * 100}%` }}
              />
            </View>
          </View>
          <Divider />
          <View className="flex-row items-center gap-2">
            <View className="flex-1" />
            <Label className="w-10 text-right">Stat</Label>
            <Label className="w-[60px] text-center">EVs</Label>
            <Label className="w-[48px] text-center">IV</Label>
          </View>
          {DISPLAY_STATS.map((stat) => {
            const tone = natureTone(stat, detail.nature);
            return (
              <View key={stat} className="flex-row items-center gap-2">
                <Link
                  href={{
                    pathname: "/ev-spots",
                    params: { stat, team: team.id, slot },
                  }}
                  asChild
                >
                  <Pressable
                    accessibilityLabel={`${STAT_NAME[stat]} EV training spots`}
                    className="flex-1 gap-1.5 active:opacity-60"
                  >
                    <View className="flex-row items-center gap-1">
                      <Text className="text-callout text-ink">
                        {STAT_NAME[stat]}
                      </Text>
                      <SymbolView
                        name={{
                          ios: "chevron.right",
                          android: "chevron_right",
                          web: "chevron_right",
                        }}
                        tintColor={colors["ink-subtle"]}
                        size={11}
                      />
                    </View>
                    <View className="h-1.5 overflow-hidden rounded-full bg-sunken">
                      <View
                        className={`h-full rounded-full ${
                          tone === "raised"
                            ? "bg-red-500"
                            : tone === "lowered"
                              ? "bg-blue-500"
                              : "bg-ink-subtle"
                        }`}
                        style={{
                          width: `${Math.min(1, detail.stats[stat] / barScale) * 100}%`,
                        }}
                      />
                    </View>
                  </Pressable>
                </Link>
                <Text
                  className={`w-10 text-right text-body font-bold ${
                    tone === "raised"
                      ? "text-red-500"
                      : tone === "lowered"
                        ? "text-blue-500"
                        : "text-ink"
                  }`}
                  style={TABULAR}
                >
                  {detail.stats[stat]}
                </Text>
                <NumberInput
                  className="w-[60px]"
                  label={`${STAT_NAME[stat]} EVs`}
                  value={member.evs[stat]}
                  onChange={(v) =>
                    change((m) => ({ ...m, evs: withEv(m.evs, stat, v) }))
                  }
                />
                <NumberInput
                  className="w-[48px]"
                  label={`${STAT_NAME[stat]} IV`}
                  value={member.ivs[stat]}
                  onChange={(v) =>
                    change((m) => ({ ...m, ivs: withIv(m.ivs, stat, v) }))
                  }
                />
              </View>
            );
          })}
          <Divider />
          {(() => {
            const hp = hiddenPower(member.ivs);
            return (
              <View className="flex-row items-center justify-between gap-2">
                <Label>Hidden Power</Label>
                <View className="flex-row items-center gap-2">
                  <TypeBadge type={hp.type} small />
                  <Text
                    className="text-callout font-bold text-ink"
                    style={TABULAR}
                  >
                    {hp.power}
                  </Text>
                </View>
              </View>
            );
          })()}
          <Divider />
          <View className="flex-row items-center justify-between gap-3 pt-0.5">
            <Link
              href={{
                pathname: "/iv-calc",
                params: {
                  pokemon: member.pokemonId,
                  level: member.level,
                  nature: member.natureId,
                  team: team.id,
                  slot,
                },
              }}
              asChild
            >
              <Pressable className="flex-row items-center gap-1 active:opacity-60">
                <Text className="text-callout font-semibold text-accent">
                  IV calculator
                </Text>
                <SymbolView
                  name={{
                    ios: "chevron.right",
                    android: "chevron_right",
                    web: "chevron_right",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={15}
                />
              </Pressable>
            </Link>
            <Link
              href={{
                pathname: "/ev-spots",
                params: {
                  stat: DISPLAY_STATS.reduce(
                    (best, s) => (member.evs[s] > member.evs[best] ? s : best),
                    DISPLAY_STATS[0]!,
                  ),
                  team: team.id,
                  slot,
                },
              }}
              asChild
            >
              <Pressable className="flex-row items-center gap-1 active:opacity-60">
                <Text className="text-callout font-semibold text-accent">
                  EV training spots
                </Text>
                <SymbolView
                  name={{
                    ios: "chevron.right",
                    android: "chevron_right",
                    web: "chevron_right",
                  }}
                  tintColor={colors["ink-subtle"]}
                  size={15}
                />
              </Pressable>
            </Link>
          </View>
        </Card>
        <Text className="px-1 text-caption text-ink-subtle">
          Tap a stat to open its EV training spots. Up to 255 EVs per stat. IVs
          go from 0 to 31. Red is raised by the nature, blue lowered.
        </Text>
      </View>

      <Pressable
        onPress={() => {
          confirmAction({
            title: `Remove ${detail.name}?`,
            message: `Remove ${detail.name} from this team?`,
            confirmLabel: "Remove",
            onConfirm: () => {
              removeMember(team.id, slot, detail.name);
              router.back();
            },
          });
        }}
        role="button"
        className="h-11 items-center justify-center rounded-tile bg-surface active:opacity-60"
      >
        <Text className="text-body font-semibold text-red-500">
          Remove from team
        </Text>
      </Pressable>
    </ScrollView>
  );
}

type MoveRect = { x: number; y: number; width: number; height: number };

function DraggableMoveTile({
  index,
  move,
  moveCount,
  surface,
  selected,
  tapSwapActive,
  pickHref,
  active,
  hover,
  lifted,
  dragX,
  dragY,
  rects,
  onLayoutRect,
  onDragStart,
  onDragEnd,
  onSwap,
  onHoldFallback,
  onTapSwap,
  onRemove,
}: {
  index: number;
  move: TeamMemberDetail["moves"][number];
  moveCount: number;
  surface: readonly [number, number, number];
  selected: boolean;
  tapSwapActive: boolean;
  pickHref: {
    pathname: "/teams/[id]/pick";
    params: { id: string; field: string; slot: number; index?: number };
  };
  active: SharedValue<number>;
  hover: SharedValue<number>;
  lifted: SharedValue<boolean>;
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  rects: SharedValue<MoveRect[]>;
  onLayoutRect: (rect: MoveRect) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onSwap: (a: number, b: number) => void;
  onHoldFallback: (index: number) => void;
  onTapSwap: () => void;
  onRemove: () => void;
}) {
  const colors = useColors();
  const canDrag = moveCount > 1 && !tapSwapActive;

  const pan = usePanGesture({
    enabled: canDrag,
    activateAfterLongPress: 350,
    shouldCancelWhenOutside: false,
    onActivate: () => {
      "worklet";
      active.set(index);
      hover.set(index);
      lifted.set(true);
      dragX.set(0);
      dragY.set(0);
      scheduleOnRN(onDragStart);
    },
    onUpdate: (e) => {
      "worklet";
      dragX.set(e.translationX);
      dragY.set(e.translationY);
      const list = rects.get();
      const self = list[index];
      if (!self) return;
      const cx = self.x + self.width / 2 + e.translationX;
      const cy = self.y + self.height / 2 + e.translationY;
      let best = index;
      let bestDist = Infinity;
      for (let j = 0; j < moveCount; j++) {
        const r = list[j];
        if (!r) continue;
        const d = Math.hypot(
          cx - (r.x + r.width / 2),
          cy - (r.y + r.height / 2),
        );
        if (d < bestDist) {
          bestDist = d;
          best = j;
        }
      }
      hover.set(best);
    },
    onDeactivate: (e) => {
      "worklet";
      const target = hover.get();
      const moved = Math.hypot(e.translationX, e.translationY);
      lifted.set(false);
      if (
        !e.canceled &&
        target >= 0 &&
        target < moveCount &&
        target !== index
      ) {
        // Immediately glide the dropped tile into the target slot on the UI
        // thread so it settles smoothly while React commits the swapped moves.
        const list = rects.get();
        const selfRect = list[index];
        const targetRect = list[target];
        if (selfRect && targetRect) {
          dragX.set(withTiming(targetRect.x - selfRect.x, { duration: 110 }));
          dragY.set(withTiming(targetRect.y - selfRect.y, { duration: 110 }));
        }
        scheduleOnRN(onSwap, index, target);
        return;
      }
      active.set(-1);
      hover.set(-1);
      dragX.set(0);
      dragY.set(0);
      if (!e.canceled && moved < 12) {
        scheduleOnRN(onHoldFallback, index);
      }
    },
    onFinalize: (e) => {
      "worklet";
      if (e.canceled && active.get() === index) {
        active.set(-1);
        hover.set(-1);
        lifted.set(false);
        dragX.set(0);
        dragY.set(0);
      }
      scheduleOnRN(onDragEnd);
    },
  });

  const animStyle = useAnimatedStyle(() => {
    const cur = active.get();
    if (cur === -1) {
      return {
        zIndex: 1,
        elevation: 0,
        shadowOpacity: 0,
        transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }],
      };
    }
    const isDragging = cur === index;
    const isLifted = isDragging && lifted.get();
    const isTarget = cur !== index && hover.get() === index;
    const list = rects.get();
    const selfRect = list[index];
    const activeRect = list[cur];
    const shiftX =
      isTarget && selfRect && activeRect ? activeRect.x - selfRect.x : 0;
    const shiftY =
      isTarget && selfRect && activeRect ? activeRect.y - selfRect.y : 0;

    return {
      zIndex: isDragging ? 50 : isTarget ? 10 : 1,
      elevation: isLifted ? 10 : isDragging ? 4 : 0,
      shadowColor: "#000",
      shadowOpacity: isLifted ? 0.18 : 0,
      shadowRadius: isLifted ? 10 : 0,
      shadowOffset: { width: 0, height: isLifted ? 4 : 0 },
      transform: [
        {
          translateX: isDragging
            ? dragX.get()
            : withSpring(shiftX, SPRING_SNAPPY),
        },
        {
          translateY: isDragging
            ? dragY.get()
            : withSpring(shiftY, SPRING_SNAPPY),
        },
        {
          scale: withSpring(isLifted ? 1.06 : 1, SPRING_SNAPPY),
        },
      ],
    };
  });

  return (
    <Animated.View
      onLayout={(e) => {
        const { x, y, width, height } = e.nativeEvent.layout;
        onLayoutRect({ x, y, width, height });
      }}
      style={[{ width: "48.8%", height: 56 }, animStyle]}
    >
      <GestureDetector gesture={pan}>
        <View
          className={`h-14 flex-row items-center overflow-hidden rounded-tile ${
            selected ? "border-2 border-accent" : ""
          }`}
          style={{
            backgroundColor: mix(hexToRgb(typeColor(move.type)), surface, 0.2),
          }}
        >
          <Pressable
            onPress={tapSwapActive ? onTapSwap : () => router.push(pickHref)}
            className="h-14 flex-1 flex-row items-center gap-2 pl-3 active:opacity-60"
          >
            <TypeDot type={move.type} size={24} />
            <Text
              className="flex-1 text-callout font-semibold text-ink"
              numberOfLines={2}
            >
              {move.name}
            </Text>
          </Pressable>
          <Pressable
            onPress={onRemove}
            aria-label={`Remove ${move.name}`}
            role="button"
            className="h-14 w-9 items-center justify-center active:opacity-60"
          >
            <SymbolView
              name={{ ios: "xmark", android: "close", web: "close" }}
              tintColor={colors["ink-muted"]}
              size={16}
            />
          </Pressable>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

function Row({
  label,
  value,
  note,
  chevron = false,
}: {
  label: string;
  value: string;
  note?: string;
  chevron?: boolean;
}) {
  const colors = useColors();
  return (
    <View className="min-h-12 flex-row items-center gap-3 px-4 py-2">
      <Text className="text-body text-ink-muted">{label}</Text>
      <View className="flex-1 items-end">
        <Text className="text-body font-semibold text-ink">{value}</Text>
        {note && <Text className="text-caption text-ink-subtle">{note}</Text>}
      </View>
      {chevron && (
        <SymbolView
          name={{
            ios: "chevron.right",
            android: "chevron_right",
            web: "chevron_right",
          }}
          tintColor={colors["ink-subtle"]}
          size={20}
        />
      )}
    </View>
  );
}

/**
 * A small box for typing a whole number; the caller clamps it.
 * Keeps a local string draft while editing so clearing the box doesn't snap
 * back to "0" mid-entry, then syncs to the clamped value on blur.
 */
function NumberInput({
  value,
  onChange,
  label,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
  className: string;
}): ReactNode {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextInput
      className={`h-9 rounded-lg bg-sunken text-center text-callout font-semibold text-ink outline-none ${className}`}
      style={[
        TABULAR,
        {
          paddingVertical: 0,
          paddingHorizontal: 4,
          includeFontPadding: false,
          textAlignVertical: "center",
        },
      ]}
      aria-label={label}
      value={draft ?? String(value)}
      onChangeText={(text) => {
        const digits = text.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
        setDraft(digits);
        if (digits !== "") {
          onChange(Number(digits));
        }
      }}
      onBlur={() => {
        if (draft === "") {
          onChange(0);
        }
        setDraft(null);
      }}
      keyboardType="number-pad"
      selectTextOnFocus
      maxLength={3}
    />
  );
}
