import { LinearGradient } from "expo-linear-gradient";
import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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

import { ItemIcon } from "@/components/item-icon";
import { SPRING_SNAPPY } from "@/components/motion";
import { PokeballMark } from "@/components/pokeball-mark";
import { useTypeGradient } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { StatCells } from "@/components/stat-cells";
import { PurposeIcon } from "@/components/teams/purpose-icon";
import { TeamCoverageCard } from "@/components/teams/team-coverage-card";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  Label,
  Pills,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import { GAMES } from "@/db/schema";
import { getTeamDetails, type TeamMemberDetail } from "@/db/team-queries";
import { confirmAction } from "@/lib/confirm";
import { GAME_INFO } from "@/lib/games";
import { issueText, natureEffect, purposeName } from "@/lib/team-labels";
import {
  isFrontier,
  MAX_TEAM_SIZE,
  TEAM_PURPOSES,
  teamIssues,
  withPurpose,
  type Team,
  type TeamMember,
} from "@/lib/teams";
import { useTeam, useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

const GAME_OPTIONS = GAMES.map((g) => ({
  value: g,
  label: GAME_INFO[g].short,
  a11yLabel: GAME_INFO[g].name,
}));

/** One team: its name and purpose, its Pokémon, and whether it can enter. */
export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { draft, committedDraftId } = useTeams();
  const savedTeam = useTeam(id);
  const committedTeam = useTeam(committedDraftId ?? "");

  const isDraft = id === "new" && !committedTeam;
  const team = id === "new" ? (committedTeam ?? draft ?? undefined) : savedTeam;

  if (!team) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Team" }} />
        <Text className="text-body text-ink-muted">
          This team no longer exists.
        </Text>
      </View>
    );
  }
  return <TeamEditor team={team} isDraft={isDraft} />;
}

function TeamEditor({ team, isDraft }: { team: Team; isDraft: boolean }) {
  const db = useDb();
  const colors = useColors();
  const {
    addTeams,
    updateTeam,
    updateDraft,
    deleteTeam,
    removeMember,
    removedMember,
    undoRemoveMember,
    clearRemovedMember,
  } = useTeams();
  const [movingSlot, setMovingSlot] = useState<number | null>(null);
  const [draggingMember, setDraggingMember] = useState(false);
  const memberActive = useSharedValue(-1);
  const memberHover = useSharedValue(-1);
  const memberLifted = useSharedValue(false);
  const memberDragX = useSharedValue(0);
  const memberDragY = useSharedValue(0);
  const memberRectsRef = useRef<MemberRect[]>([]);
  const memberRects = useSharedValue<MemberRect[]>([]);
  const pendingMemberDrop = useRef(false);

  // Clear drag transforms in the exact same commit frame React renders the new
  // member order, so swapped cards never jump or spring backward on drop.
  useLayoutEffect(() => {
    if (!pendingMemberDrop.current) return;
    pendingMemberDrop.current = false;
    memberActive.set(-1);
    memberHover.set(-1);
    memberLifted.set(false);
    memberDragX.set(0);
    memberDragY.set(0);
    setDraggingMember(false);
  }, [
    team.members,
    memberActive,
    memberHover,
    memberLifted,
    memberDragX,
    memberDragY,
  ]);

  const updateMemberRect = (slot: number, rect: MemberRect) => {
    memberRectsRef.current[slot] = rect;
    memberRectsRef.current.length = team.members.length;
    memberRects.set([...memberRectsRef.current]);
  };

  const requestDeleteMember = (slot: number, name: string) => {
    confirmAction({
      title: `Remove ${name}?`,
      message: `Remove ${name} from this team?`,
      confirmLabel: "Remove",
      onConfirm: () => {
        setMovingSlot(null);
        removeMember(team.id, slot, name);
      },
    });
  };

  const editTeam = (fn: (t: Team) => Team) => {
    if (isDraft) updateDraft(fn);
    else updateTeam(team.id, fn);
  };
  const change = (patch: Partial<Team>) =>
    editTeam((t) => ({ ...t, ...patch }));
  const [cardsReady, setCardsReady] = useState(team.members.length === 0);
  const [coverageReady, setCoverageReady] = useState(false);

  // Let the native push transition start immediately before mounting 30–50+
  // nested SVGs, gradients, and gesture detectors across all member cards.
  useEffect(() => {
    let f2: number | null = null;
    const f1 = requestAnimationFrame(() => {
      setCardsReady(true);
      f2 = requestAnimationFrame(() => setCoverageReady(true));
    });
    return () => {
      cancelAnimationFrame(f1);
      if (f2 !== null) cancelAnimationFrame(f2);
    };
  }, []);

  const details = useMemo(
    () => (cardsReady ? getTeamDetails(db, team) : []),
    [db, team, cardsReady],
  );
  const deferredDetails = useDeferredValue(details);
  const issues = teamIssues(team);

  const activeMovingSlot =
    movingSlot !== null && movingSlot < team.members.length ? movingSlot : null;

  const swapMembers = (a: number, b: number) => {
    if (a === b) return;
    editTeam((t) => {
      if (a < 0 || b < 0 || a >= t.members.length || b >= t.members.length)
        return t;
      const next = [...t.members];
      const temp = next[a]!;
      next[a] = next[b]!;
      next[b] = temp;
      return { ...t, members: next };
    });
  };

  const moveMember = (from: number, to: number) => {
    if (from === to) return;
    editTeam((t) => {
      if (
        from < 0 ||
        to < 0 ||
        from >= t.members.length ||
        to >= t.members.length
      )
        return t;
      const next = [...t.members];
      const [item] = next.splice(from, 1);
      if (!item) return t;
      next.splice(to, 0, item);
      return { ...t, members: next };
    });
  };

  const duplicateTeam = () => {
    const [copyId] = addTeams([
      {
        name: team.name ? `${team.name} (Copy)` : "Untitled team (Copy)",
        game: team.game,
        purpose: team.purpose,
        levelMode: team.levelMode,
        note: team.note,
        members: team.members.map((m) => ({
          ...m,
          moveIds: [...m.moveIds],
          evs: { ...m.evs },
          ivs: { ...m.ivs },
        })),
      },
    ]);
    if (copyId) {
      router.replace({ pathname: "/teams/[id]", params: { id: copyId } });
    }
  };

  const showUndoBar =
    !isDraft && removedMember !== null && removedMember.teamId === team.id;

  return (
    <View className="flex-1">
      <ScrollView
        scrollEnabled={!draggingMember}
        contentContainerClassName={`gap-6 px-4 pt-3 ${showUndoBar ? "pb-24" : "pb-12"}`}
        keyboardShouldPersistTaps="handled"
      >
        <Stack.Screen
          options={{ title: team.name || (isDraft ? "New team" : "Team") }}
        />

        {/* Team setup card */}
        <Card className="gap-4 p-4">
          <View className="flex-row items-center gap-3">
            <PurposeIcon purpose={team.purpose} game={team.game} size={42} />
            <View className="flex-1 flex-row items-center rounded-tile bg-sunken/60 px-3">
              <TextInput
                className="min-h-[44px] flex-1 py-1.5 text-headline font-bold text-ink outline-none"
                style={{ textAlignVertical: "center" }}
                placeholder="Name this team"
                placeholderTextColor={colors["ink-subtle"]}
                value={team.name}
                onChangeText={(name) => change({ name })}
                maxLength={40}
              />
              <SymbolView
                name={{ ios: "pencil", android: "edit", web: "edit" }}
                tintColor={colors["ink-subtle"]}
                size={15}
              />
            </View>
          </View>

          <Divider />

          <View className="gap-2">
            <Label>Purpose</Label>
            <Pills
              options={TEAM_PURPOSES.map((p) => ({
                value: p,
                label: purposeName(p).replace("Battle ", ""),
                a11yLabel: purposeName(p),
                left: <PurposeIcon purpose={p} game={team.game} size={28} />,
              }))}
              value={team.purpose}
              onChange={(p) => editTeam((t) => withPurpose(t, p))}
              surface="card"
            />
          </View>

          <View className="gap-2">
            <Label>{isFrontier(team.purpose) ? "Level mode" : "Game"}</Label>
            {isFrontier(team.purpose) ? (
              <Segmented
                options={[
                  { value: "50", label: "Level 50" },
                  { value: "open", label: "Open Level" },
                ]}
                value={team.levelMode}
                onChange={(levelMode) => change({ levelMode })}
                fill
              />
            ) : (
              <Segmented
                options={GAME_OPTIONS}
                value={team.game}
                onChange={(game) => change({ game })}
                tone="accent"
                fill
              />
            )}
          </View>
        </Card>

        {issues.length > 0 && team.members.length > 0 && (
          <View className="flex-row gap-3 rounded-card bg-amber-500/15 p-4">
            <SymbolView
              name={{
                ios: "exclamationmark.triangle.fill",
                android: "warning",
                web: "warning",
              }}
              tintColor="#D97706"
              size={22}
            />
            <View className="flex-1 gap-1">
              <Text className="text-body font-semibold text-ink">
                Can’t enter the {purposeName(team.purpose)} yet
              </Text>
              {issues.map((issue, i) => (
                <Text key={i} className="text-callout text-ink-muted">
                  {issueText(
                    issue,
                    (slot) => details[slot]?.name ?? "A Pokémon",
                  )}
                </Text>
              ))}
            </View>
          </View>
        )}

        <View className="gap-2">
          <SectionTitle
            action={
              <Text className="text-callout text-ink-subtle" style={TABULAR}>
                {team.members.length} of {MAX_TEAM_SIZE}
              </Text>
            }
          >
            Pokémon
          </SectionTitle>

          {activeMovingSlot !== null && (
            <View className="flex-row items-center justify-between gap-2 rounded-tile border border-accent/40 bg-surface px-3 py-2">
              <View className="flex-1 gap-0.5">
                <Text
                  className="text-caption font-semibold text-ink"
                  numberOfLines={1}
                >
                  Reordering {details[activeMovingSlot]?.name ?? "Pokémon"}
                </Text>
                <Text className="text-micro text-ink-muted">
                  Tap another Pokémon to swap slots
                </Text>
              </View>
              <View className="flex-row items-center gap-1">
                <Pressable
                  disabled={activeMovingSlot <= 0}
                  onPress={() => {
                    swapMembers(activeMovingSlot, activeMovingSlot - 1);
                    setMovingSlot(activeMovingSlot - 1);
                  }}
                  aria-label="Move Pokémon up"
                  className={`h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-60 ${
                    activeMovingSlot <= 0 ? "opacity-35" : ""
                  }`}
                >
                  <SymbolView
                    name={{
                      ios: "chevron.up",
                      android: "keyboard_arrow_up",
                      web: "keyboard_arrow_up",
                    }}
                    tintColor={colors.ink}
                    size={16}
                  />
                </Pressable>
                <Pressable
                  disabled={activeMovingSlot >= team.members.length - 1}
                  onPress={() => {
                    swapMembers(activeMovingSlot, activeMovingSlot + 1);
                    setMovingSlot(activeMovingSlot + 1);
                  }}
                  aria-label="Move Pokémon down"
                  className={`h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-60 ${
                    activeMovingSlot >= team.members.length - 1
                      ? "opacity-35"
                      : ""
                  }`}
                >
                  <SymbolView
                    name={{
                      ios: "chevron.down",
                      android: "keyboard_arrow_down",
                      web: "keyboard_arrow_down",
                    }}
                    tintColor={colors.ink}
                    size={16}
                  />
                </Pressable>
                <Pressable
                  onPress={() => setMovingSlot(null)}
                  className="h-8 items-center justify-center rounded-full bg-accent px-3 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-on-accent">
                    Done
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          <View className="gap-2">
            {cardsReady
              ? team.members.map((member, slot) => (
                  <DraggableMemberCard
                    key={slot}
                    team={team}
                    slot={slot}
                    member={member}
                    memberCount={team.members.length}
                    detail={details[slot] ?? null}
                    selected={activeMovingSlot === slot}
                    tapSwapActive={activeMovingSlot !== null}
                    active={memberActive}
                    hover={memberHover}
                    lifted={memberLifted}
                    dragX={memberDragX}
                    dragY={memberDragY}
                    rects={memberRects}
                    onLayoutRect={(rect) => updateMemberRect(slot, rect)}
                    onDragStart={() => {
                      setMovingSlot(null);
                      setDraggingMember(true);
                      if (Platform.OS !== "web") Vibration.vibrate(15);
                    }}
                    onDragEnd={() => {
                      if (!pendingMemberDrop.current) setDraggingMember(false);
                    }}
                    onMove={(from, to) => {
                      pendingMemberDrop.current = true;
                      moveMember(from, to);
                    }}
                    onHoldFallback={(s) => setMovingSlot(s)}
                    onTapSwap={() => {
                      if (
                        activeMovingSlot !== null &&
                        activeMovingSlot !== slot
                      ) {
                        swapMembers(activeMovingSlot, slot);
                      }
                      setMovingSlot(null);
                    }}
                    onRequestReplace={() =>
                      router.push({
                        pathname: "/teams/[id]/pick",
                        params: { id: team.id, field: "species", slot },
                      })
                    }
                    onRequestDelete={() =>
                      requestDeleteMember(
                        slot,
                        details[slot]?.name ?? "this Pokémon",
                      )
                    }
                  />
                ))
              : team.members.map((_, slot) => (
                  <View
                    key={slot}
                    className="h-44 rounded-card bg-surface/70"
                  />
                ))}
          </View>
          {team.members.length > 1 && activeMovingSlot === null && (
            <Text className="px-1 text-micro text-ink-subtle">
              Hold and drag any Pokémon to reorder.
            </Text>
          )}
          {team.members.length < MAX_TEAM_SIZE && (
            <View className="gap-1.5">
              <Link
                href={{
                  pathname: "/teams/[id]/pick",
                  params: {
                    id: isDraft ? "new" : team.id,
                    field: "species",
                    slot: "new",
                  },
                }}
                asChild
              >
                <Pressable
                  role="button"
                  className="h-16 flex-row items-center justify-center gap-2 rounded-card border border-dashed border-accent/40 bg-surface active:opacity-70"
                >
                  <SymbolView
                    name={{
                      ios: "plus.circle.fill",
                      android: "add_circle",
                      web: "add_circle",
                    }}
                    tintColor={colors.accent}
                    size={20}
                  />
                  <Text className="text-body font-semibold text-accent">
                    Add Pokémon
                  </Text>
                </Pressable>
              </Link>
              {isDraft && (
                <Text className="px-1 text-center text-micro text-ink-subtle">
                  Add at least one Pokémon to save this team.
                </Text>
              )}
            </View>
          )}
        </View>

        {team.members.length > 0 && coverageReady && (
          <TeamCoverageCard details={deferredDetails} game={team.game} />
        )}

        <View className="gap-2">
          <SectionTitle>Notes</SectionTitle>
          <TextInput
            className="min-h-24 rounded-card bg-surface p-4 text-body text-ink outline-none"
            placeholder="Leads, strategy, what to watch for"
            placeholderTextColor={colors["ink-subtle"]}
            value={team.note}
            onChangeText={(note) => change({ note })}
            multiline
            textAlignVertical="top"
            maxLength={1000}
          />
        </View>

        {!isDraft && (
          <>
            <View className="flex-row gap-2.5">
              {team.members.length > 0 && (
                <Link
                  href={{
                    pathname: "/teams/[id]/export",
                    params: { id: team.id },
                  }}
                  asChild
                >
                  <Pressable
                    role="button"
                    className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-70"
                  >
                    <SymbolView
                      name={{
                        ios: "square.and.arrow.up",
                        android: "share",
                        web: "share",
                      }}
                      tintColor={colors.accent}
                      size={18}
                    />
                    <Text className="text-callout font-semibold text-accent">
                      Share text
                    </Text>
                  </Pressable>
                </Link>
              )}
              <Pressable
                onPress={duplicateTeam}
                role="button"
                className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-70"
              >
                <SymbolView
                  name={{
                    ios: "doc.on.doc",
                    android: "content_copy",
                    web: "content_copy",
                  }}
                  tintColor={colors.ink}
                  size={18}
                />
                <Text className="text-callout font-semibold text-ink">
                  Duplicate
                </Text>
              </Pressable>
            </View>

            <DeleteButton
              onDelete={() => {
                router.back();
                deleteTeam(team.id);
              }}
            />
          </>
        )}
      </ScrollView>

      {showUndoBar && removedMember && (
        <View
          style={{
            position: "absolute",
            left: 16,
            right: 16,
            bottom: 16,
            elevation: 4,
            shadowColor: "#000",
            shadowOpacity: 0.14,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 3 },
          }}
          className="flex-row items-center justify-between gap-3 rounded-card bg-ink px-4 py-3"
        >
          <Text
            className="flex-1 text-callout font-medium text-canvas"
            numberOfLines={1}
          >
            Removed {removedMember.name}
          </Text>
          <Pressable
            onPress={undoRemoveMember}
            hitSlop={8}
            className="rounded-full bg-accent px-3.5 py-1.5 active:opacity-75"
          >
            <Text className="text-caption font-bold text-on-accent">Undo</Text>
          </Pressable>
          <Pressable
            onPress={clearRemovedMember}
            aria-label="Dismiss"
            hitSlop={8}
            className="active:opacity-60"
          >
            <SymbolView
              name={{ ios: "xmark", android: "close", web: "close" }}
              tintColor={colors.canvas}
              size={14}
            />
          </Pressable>
        </View>
      )}
    </View>
  );
}

type MemberRect = { y: number; height: number };

/** A member in full, tinted in its own colours; hold & drag to reorder or tap to edit. */
function DraggableMemberCard({
  team,
  slot,
  member,
  memberCount,
  detail,
  selected = false,
  tapSwapActive = false,
  active,
  hover,
  lifted,
  dragX,
  dragY,
  rects,
  onLayoutRect,
  onDragStart,
  onDragEnd,
  onMove,
  onHoldFallback,
  onTapSwap,
  onRequestReplace,
  onRequestDelete,
}: {
  team: Team;
  slot: number;
  member: TeamMember;
  memberCount: number;
  detail: TeamMemberDetail | null;
  selected?: boolean;
  tapSwapActive?: boolean;
  active: SharedValue<number>;
  hover: SharedValue<number>;
  lifted: SharedValue<boolean>;
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  rects: SharedValue<MemberRect[]>;
  onLayoutRect: (rect: MemberRect) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onMove: (from: number, to: number) => void;
  onHoldFallback: (slot: number) => void;
  onTapSwap: () => void;
  onRequestReplace: () => void;
  onRequestDelete: () => void;
}) {
  const colors = useColors();
  const gradient = useTypeGradient({
    id: member.pokemonId,
    type1: detail?.type1 ?? "normal",
    type2: detail?.type2 ?? null,
  });
  const canDrag = memberCount > 1 && !tapSwapActive;

  const pan = usePanGesture({
    enabled: canDrag,
    activateAfterLongPress: 350,
    shouldCancelWhenOutside: false,
    onActivate: () => {
      "worklet";
      active.set(slot);
      hover.set(slot);
      lifted.set(true);
      dragX.set(0);
      dragY.set(0);
      scheduleOnRN(onDragStart);
    },
    onUpdate: (e) => {
      "worklet";
      dragX.set(e.translationX * 0.25);
      dragY.set(e.translationY);
      const list = rects.get();
      const self = list[slot];
      if (!self) return;
      const cy = self.y + self.height / 2 + e.translationY;
      let best = slot;
      if (e.translationY > 0) {
        for (let j = slot + 1; j < memberCount; j++) {
          const r = list[j];
          if (r && cy > r.y + r.height / 2) best = j;
        }
      } else if (e.translationY < 0) {
        for (let j = slot - 1; j >= 0; j--) {
          const r = list[j];
          if (r && cy < r.y + r.height / 2) best = j;
        }
      }
      hover.set(best);
    },
    onDeactivate: (e) => {
      "worklet";
      const target = hover.get();
      const moved = Math.abs(e.translationY);
      lifted.set(false);
      if (
        !e.canceled &&
        target >= 0 &&
        target < memberCount &&
        target !== slot
      ) {
        // Immediately glide the dropped card into its exact landing position on
        // the UI thread so it settles smoothly while React commits the reorder.
        const list = rects.get();
        const selfRect = list[slot];
        const targetRect = list[target];
        if (selfRect && targetRect) {
          const destY =
            target > slot
              ? targetRect.y + targetRect.height - selfRect.height - selfRect.y
              : targetRect.y - selfRect.y;
          dragX.set(withTiming(0, { duration: 110 }));
          dragY.set(withTiming(destY, { duration: 110 }));
        }
        scheduleOnRN(onMove, slot, target);
        return;
      }
      active.set(-1);
      hover.set(-1);
      dragX.set(0);
      dragY.set(0);
      if (!e.canceled && moved < 12) {
        scheduleOnRN(onHoldFallback, slot);
      }
    },
    onFinalize: (e) => {
      "worklet";
      if (e.canceled && active.get() === slot) {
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
    const target = hover.get();
    const isDragging = cur === slot;
    const isLifted = isDragging && lifted.get();
    let shiftY = 0;
    if (!isDragging) {
      const draggedH = (rects.get()[cur]?.height ?? 160) + 8;
      if (cur < target && slot > cur && slot <= target) {
        shiftY = -draggedH;
      } else if (cur > target && slot >= target && slot < cur) {
        shiftY = draggedH;
      }
    }
    return {
      zIndex: isDragging ? 50 : 1,
      elevation: isLifted ? 10 : isDragging ? 4 : 0,
      shadowColor: "#000",
      shadowOpacity: isLifted ? 0.18 : 0,
      shadowRadius: isLifted ? 12 : 0,
      shadowOffset: { width: 0, height: isLifted ? 6 : 0 },
      transform: [
        { translateX: isDragging ? dragX.get() : 0 },
        {
          translateY: isDragging
            ? dragY.get()
            : withSpring(shiftY, SPRING_SNAPPY),
        },
        {
          scale: withSpring(isLifted ? 1.03 : 1, SPRING_SNAPPY),
        },
      ],
    };
  });

  const inner = (
    <>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.6 }}
        style={{ position: "absolute", inset: 0 }}
      />
      <PokeballMark
        size={120}
        style={{ position: "absolute", left: -22, top: -22 }}
      />
      <View className="gap-3 p-4">
        <View className="flex-row items-center gap-3">
          <Sprite id={member.pokemonId} size={72} game={team.game} />
          <View className="flex-1 gap-1">
            <View className="flex-row items-center gap-2">
              <Text
                className="flex-shrink text-headline font-bold text-ink"
                numberOfLines={1}
              >
                {detail?.name ?? "Unknown Pokémon"}
              </Text>
              <View className="rounded-md bg-surface/70 px-1.5 py-0.5">
                <Text
                  className="text-micro font-semibold text-ink-muted"
                  style={TABULAR}
                >
                  Lv. {member.level}
                </Text>
              </View>
              <View className="ml-auto flex-row items-center gap-1.5">
                {detail && (
                  <>
                    <TypeDot type={detail.type1} size={20} />
                    {detail.type2 && <TypeDot type={detail.type2} size={20} />}
                  </>
                )}
                {!tapSwapActive && (
                  <>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        onRequestReplace();
                      }}
                      accessibilityLabel={`Switch ${detail?.name ?? "Pokémon"}`}
                      hitSlop={6}
                      className="h-7 w-7 items-center justify-center rounded-full bg-surface/65 active:opacity-60"
                    >
                      <SymbolView
                        name={{
                          ios: "arrow.left.arrow.right",
                          android: "swap_horiz",
                          web: "swap_horiz",
                        }}
                        tintColor={colors["ink-muted"]}
                        size={14}
                      />
                    </Pressable>
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        onRequestDelete();
                      }}
                      accessibilityLabel={`Remove ${detail?.name ?? "Pokémon"}`}
                      hitSlop={6}
                      className="h-7 w-7 items-center justify-center rounded-full bg-surface/65 active:opacity-60"
                    >
                      <SymbolView
                        name={{
                          ios: "trash",
                          android: "delete_outline",
                          web: "delete_outline",
                        }}
                        tintColor={colors["ink-muted"]}
                        size={14}
                      />
                    </Pressable>
                  </>
                )}
                <Chevron />
              </View>
            </View>
            {detail && (
              <>
                <View className="flex-row flex-wrap items-center gap-1">
                  {detail.itemName && member.itemId !== null ? (
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation();
                        router.push({
                          pathname: "/item/[id]",
                          params: { id: member.itemId! },
                        });
                      }}
                      hitSlop={4}
                      className="flex-row items-center gap-1 active:opacity-60"
                    >
                      <ItemIcon id={member.itemId} size={18} />
                      <Text className="text-callout font-semibold text-ink underline decoration-ink-subtle">
                        {detail.itemName}
                      </Text>
                    </Pressable>
                  ) : (
                    <Text className="text-callout text-ink-muted">No item</Text>
                  )}
                  {detail.abilityName ? (
                    <Text
                      className="text-callout text-ink-muted"
                      numberOfLines={1}
                    >
                      · {detail.abilityName}
                    </Text>
                  ) : null}
                </View>
                <Text className="text-callout text-ink-muted">
                  <Text className="font-semibold text-ink">
                    {detail.nature.name}
                  </Text>
                  {"  "}
                  {natureEffect(detail.nature)}
                </Text>
              </>
            )}
          </View>
        </View>
        {detail &&
          (detail.moves.length > 0 ? (
            <View className="flex-row flex-wrap gap-1.5">
              {detail.moves.map((m) => (
                <Pressable
                  key={m.id}
                  onPress={(e) => {
                    e.stopPropagation();
                    router.push({
                      pathname: "/move/[id]",
                      params: { id: m.id },
                    });
                  }}
                  className="w-[48.5%] flex-row items-center gap-1.5 rounded-lg bg-surface/85 py-1.5 pl-1.5 pr-2.5 active:opacity-60"
                >
                  <TypeDot type={m.type} size={18} />
                  <Text
                    className="flex-1 text-callout font-semibold text-ink"
                    numberOfLines={1}
                  >
                    {m.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text className="text-callout text-ink-muted">
              No moves yet. Tap to choose them.
            </Text>
          ))}
        {detail && (
          <StatCells stats={detail.stats} nature={detail.nature} strip />
        )}
      </View>
    </>
  );

  const cardClass = `overflow-hidden rounded-card active:opacity-70 ${
    selected ? "border-2 border-accent" : ""
  }`;

  return (
    <Animated.View
      onLayout={(e) => {
        const { y, height } = e.nativeEvent.layout;
        onLayoutRect({ y, height });
      }}
      style={animStyle}
    >
      <GestureDetector gesture={pan}>
        <Pressable
          onPress={
            tapSwapActive
              ? onTapSwap
              : () =>
                  router.push({
                    pathname: "/teams/[id]/member/[slot]",
                    params: { id: team.id, slot },
                  })
          }
          className={cardClass}
        >
          {inner}
        </Pressable>
      </GestureDetector>
    </Animated.View>
  );
}

/** Deleting can't be undone, so it asks once, in place. */
function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Pressable
        onPress={() => setAsking(true)}
        role="button"
        className="h-11 items-center justify-center active:opacity-60"
      >
        <Text className="text-body font-semibold text-red-500">
          Delete team
        </Text>
      </Pressable>
    );
  }
  return (
    <View className="items-center gap-3">
      <Text className="text-callout text-ink-muted">
        Delete this team for good?
      </Text>
      <View className="flex-row gap-2">
        <Pressable
          onPress={() => setAsking(false)}
          role="button"
          className="h-11 justify-center rounded-full bg-surface px-5 active:opacity-60"
        >
          <Text className="text-body font-semibold text-ink">Keep it</Text>
        </Pressable>
        <Pressable
          onPress={onDelete}
          role="button"
          className="h-11 justify-center rounded-full bg-red-500 px-5 active:opacity-60"
        >
          <Text className="text-body font-semibold text-white">
            Delete team
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
