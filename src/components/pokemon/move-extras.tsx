/**
 * What a move row shows that differs between the Gen 3 and Gen 4 apps (each
 * has its own version of this file; moves-page.tsx is shared).
 */
import { Link } from "expo-router";
import { useMemo } from "react";
import { Pressable, Text, View } from "react-native";

import { Chevron } from "@/components/ui";
import { useDb } from "@/db";
import type { LearnsetMove } from "@/db/queries";
import { getMoveObtainInfo } from "@/db/reference-queries";
import type { Game } from "@/db/schema";
import { damageClass } from "@/lib/damage-class";
import { GAME_INFO } from "@/lib/games";
import { formatCost, ITEM_LOCATION_KIND_LABELS } from "@/lib/reference-labels";

/** In Gen 3 a move's category comes from its type. */
export function moveCategory(move: LearnsetMove) {
  return damageClass(move);
}

/** Gen 4 tags moves with a priority here; gen3.db doesn't store it. */
export function MoveExtraTags(_: { move: LearnsetMove }) {
  return null;
}

/**
 * Compact inline TM/HM or Move Tutor location hint inside an expanded move row.
 */
export function MoveObtainHint({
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
