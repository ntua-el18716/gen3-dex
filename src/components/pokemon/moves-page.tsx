import { Link } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { LinearTransition } from "react-native-reanimated";

import { CategoryIcon } from "@/components/category-icon";
import { ExpandReveal } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Card, Chevron, Label, Segmented, TABULAR, Tag } from "@/components/ui";
import { useDb } from "@/db";
import { getEggMoveBreeding } from "@/db/breeding-queries";
import type { LearnsetMove, LearnsetSection } from "@/db/queries";
import { getMoveObtainInfo } from "@/db/reference-queries";
import type { Game, LearnMethod } from "@/db/schema";
import { formatFatherLearn } from "@/lib/breeding";
import { damageClass } from "@/lib/damage-class";
import { GAME_INFO } from "@/lib/games";
import { formatCost, ITEM_LOCATION_KIND_LABELS } from "@/lib/reference-labels";

const METHOD_LABELS: Record<LearnMethod, string> = {
  level: "Level up",
  machine: "TM/HM",
  tutor: "Tutor",
  egg: "Egg",
};

/** The Moves tab: one learn method at a time, one line per move. */
export function MovesPage({
  pokemonId,
  sections,
  game,
}: {
  pokemonId: number;
  sections: LearnsetSection[];
  game: Game;
}) {
  const [method, setMethod] = useState<LearnMethod>("level");
  // A method the game has no moves for (e.g. after switching games) falls
  // back to the first one it has.
  const section =
    sections.find((s) => s.method === method) ?? sections[0] ?? null;

  if (!section) {
    return (
      <Text className="p-8 text-center text-body text-ink-muted">
        No moves recorded for {GAME_INFO[game].name}.
      </Text>
    );
  }
  const label =
    section.method === "level"
      ? "Lv"
      : section.method === "machine"
        ? "TM"
        : "";

  return (
    <View className="gap-4 px-4 pb-12 pt-5">
      <Segmented
        options={sections.map((s) => ({
          value: s.method,
          label: METHOD_LABELS[s.method],
          count: s.data.length,
        }))}
        value={section.method}
        onChange={setMethod}
        fill
      />

      <View className="gap-1.5">
        <View className="flex-row items-center gap-2 px-4">
          {label !== "" && <Label className="w-9">{label}</Label>}
          <Label className="flex-1">Move</Label>
          <Label className="w-10 text-right">Power</Label>
          <Label className="w-11 text-right">Acc.</Label>
        </View>
        <Card>
          {section.data.map((move, i) => (
            <MoveRow
              key={`${move.moveId}-${move.level}`}
              pokemonId={pokemonId}
              game={game}
              move={move}
              showLabel={label !== ""}
              first={i === 0}
            />
          ))}
        </Card>
      </View>
    </View>
  );
}

/** One move; tapping it shows its description, PP and (for egg moves) how to breed it. */
function MoveRow({
  pokemonId,
  game,
  move,
  showLabel,
  first,
}: {
  pokemonId: number;
  game: Game;
  move: LearnsetMove;
  showLabel: boolean;
  first: boolean;
}) {
  const [open, setOpen] = useState(false);
  const cls = damageClass(move);
  const label =
    move.method === "level"
      ? String(move.level)
      : (move.machine ?? "").replace(/^TM/, "");
  return (
    <Animated.View layout={LinearTransition.duration(180)}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`px-4 py-3 active:bg-sunken ${first ? "" : "border-t border-line"}`}
      >
        <View className="flex-row items-center gap-2">
          {showLabel && (
            <Text
              className="w-9 text-callout font-medium text-ink-subtle"
              style={TABULAR}
            >
              {label}
            </Text>
          )}
          <View className="flex-1">
            <Text className="text-body font-semibold text-ink">
              {move.name}
            </Text>
            {/* An earlier stage's egg move, which this Pokémon keeps. */}
            {move.from && (
              <Text className="text-caption text-ink-subtle">
                From {move.from}
              </Text>
            )}
          </View>
          <TypeDot type={move.type} size={22} />
          <CategoryIcon cls={cls} />
          <Text
            className="w-10 text-right text-callout font-medium text-ink-muted"
            style={TABULAR}
          >
            {/* 0 = status move, 1 = power is calculated (e.g. Low Kick). */}
            {move.power === 0 ? "—" : move.power === 1 ? "var" : move.power}
          </Text>
          <Text
            className="w-11 text-right text-callout font-medium text-ink-muted"
            style={TABULAR}
          >
            {/* 0 = never misses. */}
            {move.accuracy === 0 ? "—" : `${move.accuracy}%`}
          </Text>
        </View>
        {open && (
          <ExpandReveal
            style={showLabel ? { paddingLeft: 44 } : undefined}
          >
            <View className="gap-2.5 pb-0.5 pt-2">
              <Text className="text-callout text-ink-muted">
                {move.description}
              </Text>
              {move.method === "egg" && (
                <EggMoveHint
                  pokemonId={pokemonId}
                  moveId={move.moveId}
                  game={game}
                />
              )}
              {(move.method === "machine" || move.method === "tutor") && (
                <MoveObtainHint
                  moveId={move.moveId}
                  method={move.method}
                  game={game}
                />
              )}
              <View className="flex-row items-center gap-1.5">
                <Tag>{`PP ${move.pp}`}</Tag>
                <Tag>{cls[0]!.toUpperCase() + cls.slice(1)}</Tag>
                {move.makesContact && <Tag>Contact</Tag>}
                <View className="flex-1" />
                <Link
                  href={{ pathname: "/move/[id]", params: { id: move.moveId } }}
                  className="text-callout font-semibold text-accent"
                >
                  Who learns it
                </Link>
              </View>
            </View>
          </ExpandReveal>
        )}
      </Pressable>
    </Animated.View>
  );
}

/**
 * Inline breeding summary inside an expanded egg move row; tapping opens the
 * full breeding guide (/breed) with all fathers, chains and game switching.
 */
function EggMoveHint({
  pokemonId,
  moveId,
  game,
}: {
  pokemonId: number;
  moveId: number;
  game: Game;
}) {
  const db = useDb();
  const plan = useMemo(
    () => getEggMoveBreeding(db, pokemonId, moveId, game),
    [db, pokemonId, moveId, game],
  );
  if (!plan) return null;

  const gameName = GAME_INFO[game].name;
  const { directFathers, smeargleFather, chains, mother } = plan;

  let summary: string;
  let spriteIds: number[] = [];

  if (directFathers.length > 0) {
    const shown = directFathers.slice(0, 3);
    spriteIds = shown.map((f) => f.species.id);
    const list = shown
      .map((f) => `${f.species.name} (${formatFatherLearn(f.learn)})`)
      .join(", ");
    const extra =
      directFathers.length > shown.length
        ? ` +${directFathers.length - shown.length} more`
        : "";
    summary = mother.dittoOnly
      ? `Breed ♂ ${list}${extra} with Ditto`
      : `♂ ${list}${extra}`;
  } else if (chains.length > 0) {
    const best = chains[0]!;
    spriteIds = [
      ...best.steps.map((s) => s.father.id),
      best.steps.at(-1)!.hatches.id,
    ];
    const path = [
      ...best.steps.map((s) => `♂ ${s.father.name}`),
      best.steps.at(-1)!.hatches.name,
    ].join(" → ");
    summary = `Chain: ${path}`;
  } else if (smeargleFather) {
    spriteIds = [smeargleFather.species.id];
    summary = "♂ Smeargle (Sketch in battle)";
  } else if (plan.otherGames.length > 0) {
    summary = `Can't be bred in ${gameName} (available in ${plan.otherGames
      .map((g) => GAME_INFO[g].name)
      .join(", ")})`;
  } else {
    summary = `Can't be bred in ${gameName}`;
  }

  return (
    <Link
      href={{
        pathname: "/breed",
        params: { pokemon: pokemonId, move: moveId },
      }}
      asChild
    >
      <Pressable className="gap-1.5 rounded-tile bg-sunken px-3 py-2.5 active:opacity-70">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-caption font-semibold text-ink">
            How to breed
            {mother.incense ? ` · Hold ${mother.incense}` : ""}
          </Text>
          <View className="flex-row items-center gap-0.5">
            <Text className="text-caption font-semibold text-accent">
              Full guide
            </Text>
            <Chevron />
          </View>
        </View>
        {spriteIds.length > 0 && (
          <View className="flex-row items-center gap-1">
            {spriteIds.map((id, idx) => (
              <View
                key={`${id}-${idx}`}
                className="flex-row items-center gap-1"
              >
                {chains.length > 0 && directFathers.length === 0 && idx > 0 && (
                  <Text className="text-caption text-ink-subtle">→</Text>
                )}
                <Sprite id={id} size={32} />
              </View>
            ))}
          </View>
        )}
        <Text className="text-caption text-ink-muted">{summary}</Text>
      </Pressable>
    </Link>
  );
}

/**
 * Compact inline TM/HM or Move Tutor location hint inside an expanded move row.
 */
function MoveObtainHint({
  moveId,
  method,
  game,
}: {
  moveId: number;
  method: "machine" | "tutor";
  game: Game;
}) {
  const db = useDb();
  const info = useMemo(
    () => getMoveObtainInfo(db, moveId, game),
    [db, moveId, game],
  );

  let title: string;
  let summary: string;

  if (method === "machine") {
    title = info.machine
      ? `Where to get ${info.machine}`
      : "Where to get TM/HM";
    if (info.machineLocations.length === 0) {
      summary = `Not found on the map in ${GAME_INFO[game].name}`;
    } else {
      const shown = info.machineLocations.slice(0, 2).map((l) => {
        const cost = formatCost(l.cost, l.costUnit);
        return cost
          ? `${l.locationName} (${cost})`
          : `${l.locationName} (${ITEM_LOCATION_KIND_LABELS[l.kind]})`;
      });
      const extra =
        info.machineLocations.length > shown.length
          ? ` +${info.machineLocations.length - shown.length} more`
          : "";
      summary = shown.join(" · ") + extra;
    }
  } else {
    title = "Move Tutor";
    if (info.tutors.length === 0) {
      summary = `No tutor in ${GAME_INFO[game].name}`;
    } else {
      summary = info.tutors
        .map((t) => {
          const cost = formatCost(t.cost, t.costUnit);
          return cost
            ? `${t.locationName} (${cost})`
            : `${t.locationName} (Once per save)`;
        })
        .join(" · ");
    }
  }

  return (
    <Link
      href={
        method === "machine" && info.machineItemId !== null
          ? { pathname: "/item/[id]", params: { id: info.machineItemId } }
          : { pathname: "/move/[id]", params: { id: moveId } }
      }
      asChild
    >
      <Pressable className="gap-0.5 rounded-tile bg-sunken px-3 py-2 active:opacity-70">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-caption font-semibold text-ink">{title}</Text>
          <Chevron />
        </View>
        <Text className="text-caption text-ink-muted">{summary}</Text>
      </Pressable>
    </Link>
  );
}
