import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { FlatList, Pressable, Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { dexNumber } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Divider, SearchField, Segmented, TABULAR } from "@/components/ui";
import { useDb } from "@/db";
import type { PokemonType } from "@/db/schema";
import {
  getTeachableMoves,
  listHoldItems,
  listMoves,
  listNatures,
  listSpecies,
} from "@/db/team-queries";
import { natureEffect } from "@/lib/team-labels";
import {
  defaultLevel,
  MAX_MOVES,
  MAX_TEAM_SIZE,
  newMember,
  withSpecies,
  type Team,
  type TeamMember,
} from "@/lib/teams";
import { useTeam, useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

const FIELDS = ["species", "move", "item", "nature"] as const;
type PickField = (typeof FIELDS)[number];

const TITLES: Record<PickField, string> = {
  species: "Choose Pokémon",
  move: "Choose moves",
  item: "Choose a held item",
  nature: "Choose a nature",
};

type Option = {
  key: string;
  title: string;
  detail?: string;
  aside?: string;
  species?: { id: number; ability1Id: number; name: string };
  move?: { id: number; type: PokemonType; name: string };
  itemId?: number | null;
  natureId?: number;
};

/**
 * Picker for Pokémon, moves, items, and natures.
 * - Adding Pokémon (`slot === "new"`) and picking moves (`field === "move"`)
 *   stage selections in a live top bar so you can add an entire squad or
 *   4-move set in one visit, then confirm with Done (or cancel cleanly with Back).
 * - Single-value choices (replacing species, held item, nature) apply on tap.
 */
export default function PickScreen() {
  const params = useLocalSearchParams<{
    id: string;
    field: string;
    slot: string;
    index?: string;
  }>();
  const field = FIELDS.find((f) => f === params.field);
  const { draft } = useTeams();
  const savedTeam = useTeam(params.id);
  const team = params.id === "new" ? (draft ?? undefined) : savedTeam;

  if (!team || !field) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Choose" }} />
        <Text className="text-body text-ink-muted">
          Nothing to choose here.
        </Text>
      </View>
    );
  }
  return (
    <Picker
      team={team}
      isDraft={params.id === "new"}
      field={field}
      slot={params.slot === "new" ? "new" : Number(params.slot)}
      index={Number(params.index ?? 0)}
    />
  );
}

function Picker({
  team,
  isDraft,
  field,
  slot,
  index,
}: {
  team: Team;
  isDraft: boolean;
  field: PickField;
  slot: number | "new";
  index: number;
}) {
  const db = useDb();
  const colors = useColors();
  const { updateTeam, commitDraft } = useTeams();
  const [query, setQuery] = useState("");
  const [allMoves, setAllMoves] = useState(false);
  const member = slot === "new" ? undefined : team.members[slot];

  const isMultiSpecies = field === "species" && slot === "new";
  const isMultiMove = field === "move";

  const [stagedSpecies, setStagedSpecies] = useState<
    { id: number; ability1Id: number; name: string }[]
  >([]);
  const [stagedMoveIds, setStagedMoveIds] = useState<number[]>(() =>
    member ? [...member.moveIds] : [],
  );

  const allMoveMap = useMemo(() => {
    if (!isMultiMove)
      return new Map<number, { id: number; name: string; type: PokemonType }>();
    return new Map(
      listMoves(db).map((m) => [
        m.id,
        { id: m.id, name: m.name, type: m.type },
      ]),
    );
  }, [db, isMultiMove]);

  const options = useMemo((): Option[] => {
    switch (field) {
      case "species":
        return listSpecies(db).map((p) => ({
          key: String(p.id),
          title: p.name,
          aside: dexNumber(p.id),
          species: { id: p.id, ability1Id: p.ability1Id, name: p.name },
        }));
      case "move": {
        if (!member) return [];
        const moves = allMoves
          ? listMoves(db)
          : getTeachableMoves(db, member.pokemonId, team.game);
        return moves.map((mv) => ({
          key: String(mv.id),
          title: mv.name,
          detail: [
            mv.how,
            mv.power > 1
              ? `Power ${mv.power}`
              : mv.power === 1
                ? "Power varies"
                : "Status",
            mv.accuracy > 0 ? `${mv.accuracy}%` : null,
            `${mv.pp} PP`,
          ]
            .filter(Boolean)
            .join(" · "),
          move: { id: mv.id, type: mv.type, name: mv.name },
        }));
      }
      case "item":
        return [
          { key: "none", title: "No item", itemId: null },
          ...listHoldItems(db).map((it) => ({
            key: String(it.id),
            title: it.name,
            detail: it.description,
            itemId: it.id,
          })),
        ];
      case "nature":
        return listNatures(db).map((n) => ({
          key: String(n.id),
          title: n.name,
          aside: natureEffect(n),
          natureId: n.id,
        }));
    }
  }, [db, field, member, team.game, allMoves]);

  const q = query.trim().toLowerCase();
  const digits = q.replace(/^#/, "");
  const paddedNum = /^\d+$/.test(digits) ? `#${digits.padStart(3, "0")}` : null;
  const shown = useMemo(
    () =>
      q
        ? options.filter(
            (o) =>
              o.title.toLowerCase().includes(q) ||
              o.aside === `#${q}` ||
              (paddedNum !== null && o.aside === paddedNum),
          )
        : options,
    [options, q, paddedNum],
  );

  const editMember = (change: (m: TeamMember) => TeamMember) => {
    updateTeam(team.id, (t) => ({
      ...t,
      members: t.members.map((m, i) => (i === slot ? change(m) : m)),
    }));
  };

  const remainingSpeciesSlots =
    MAX_TEAM_SIZE - team.members.length - stagedSpecies.length;

  const commitSpecies = () => {
    if (stagedSpecies.length === 0) return;
    const added = stagedSpecies.map((p) =>
      newMember(p.id, p.ability1Id, defaultLevel(team)),
    );
    if (isDraft) {
      commitDraft(added);
    } else {
      updateTeam(team.id, (t) => ({
        ...t,
        members: [...t.members, ...added].slice(0, MAX_TEAM_SIZE),
      }));
    }
    router.back();
  };

  const applyMoveIds = (next: number[]) => {
    const trimmed = next.slice(0, MAX_MOVES);
    setStagedMoveIds(trimmed);
    editMember((m) => ({ ...m, moveIds: trimmed }));
  };

  const commitMoves = () => {
    router.back();
  };

  const handleOptionPress = (o: Option) => {
    if (isMultiSpecies && o.species) {
      if (remainingSpeciesSlots <= 0) return;
      const picked = o.species;
      setStagedSpecies((prev) => [...prev, picked]);
      if (query.trim().length > 0) setQuery("");
      return;
    }

    if (isMultiMove && o.move) {
      const moveId = o.move.id;
      let next: number[];
      if (stagedMoveIds.includes(moveId)) {
        next = stagedMoveIds.filter((id) => id !== moveId);
      } else if (stagedMoveIds.length < MAX_MOVES) {
        next = [...stagedMoveIds, moveId];
      } else if (index >= 0 && index < stagedMoveIds.length) {
        next = stagedMoveIds.map((id, i) => (i === index ? moveId : id));
      } else {
        next = stagedMoveIds;
      }
      if (next !== stagedMoveIds) {
        applyMoveIds(next);
      }
      if (query.trim().length > 0) setQuery("");
      return;
    }

    if (field === "species" && o.species) {
      const { id, ability1Id } = o.species;
      editMember((m) => withSpecies(m, id, ability1Id));
      router.back();
      return;
    }
    if (field === "item") {
      editMember((m) => ({ ...m, itemId: o.itemId ?? null }));
      router.back();
      return;
    }
    if (field === "nature" && o.natureId !== undefined) {
      const natureId = o.natureId;
      editMember((m) => ({ ...m, natureId }));
      router.back();
    }
  };

  const stagedMoveSet = useMemo(() => new Set(stagedMoveIds), [stagedMoveIds]);
  const stagedSpeciesCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const p of stagedSpecies) {
      counts.set(p.id, (counts.get(p.id) ?? 0) + 1);
    }
    return counts;
  }, [stagedSpecies]);

  const movesChanged =
    member !== undefined &&
    (stagedMoveIds.length !== member.moveIds.length ||
      stagedMoveIds.some((id, i) => member.moveIds[i] !== id));

  return (
    <View className="flex-1 bg-canvas">
      <Stack.Screen
        options={{
          title:
            field === "species" && slot !== "new"
              ? "Change Pokémon"
              : TITLES[field],
        }}
      />

      <View className="gap-2.5 px-4 pb-3 pt-2">
        <SearchField value={query} onChange={setQuery} placeholder="Search" />

        {/* Live multi-select party strip when adding Pokémon */}
        {isMultiSpecies && (
          <View className="gap-2 rounded-card bg-surface p-3">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-caption font-semibold text-ink-muted">
                {stagedSpecies.length === 0
                  ? `Tap Pokémon to add (${team.members.length}/${MAX_TEAM_SIZE})`
                  : `${team.members.length + stagedSpecies.length} of ${MAX_TEAM_SIZE} · tap a chip to undo`}
              </Text>
              <Pressable
                disabled={stagedSpecies.length === 0}
                onPress={commitSpecies}
                className={`h-8 flex-row items-center gap-1 rounded-full px-3.5 active:opacity-75 ${
                  stagedSpecies.length > 0
                    ? "bg-accent"
                    : "bg-sunken opacity-50"
                }`}
              >
                <Text
                  className={`text-caption font-bold ${
                    stagedSpecies.length > 0
                      ? "text-on-accent"
                      : "text-ink-subtle"
                  }`}
                >
                  {isDraft
                    ? `Create${stagedSpecies.length > 0 ? ` (${stagedSpecies.length})` : ""}`
                    : `Add${stagedSpecies.length > 0 ? ` (${stagedSpecies.length})` : ""}`}
                </Text>
              </Pressable>
            </View>

            <View className="flex-row gap-1.5">
              {Array.from({ length: MAX_TEAM_SIZE }, (_, i) => {
                const existing = team.members[i];
                const stagedIdx = i - team.members.length;
                const staged =
                  stagedIdx >= 0 ? stagedSpecies[stagedIdx] : undefined;
                if (existing) {
                  return (
                    <View
                      key={i}
                      className="h-11 flex-1 items-center justify-center rounded-tile bg-sunken/70 opacity-65"
                    >
                      <Sprite
                        id={existing.pokemonId}
                        size={34}
                        game={team.game}
                      />
                    </View>
                  );
                }
                if (staged) {
                  return (
                    <Pressable
                      key={i}
                      onPress={() =>
                        setStagedSpecies((prev) =>
                          prev.filter((_, idx) => idx !== stagedIdx),
                        )
                      }
                      aria-label={`Remove ${staged.name}`}
                      className="h-11 flex-1 items-center justify-center rounded-tile border border-accent/50 bg-accent/10 active:opacity-60"
                    >
                      <Sprite id={staged.id} size={34} game={team.game} />
                      <View className="absolute -right-1 -top-1 h-4 w-4 items-center justify-center rounded-full bg-ink">
                        <SymbolView
                          name={{
                            ios: "xmark",
                            android: "close",
                            web: "close",
                          }}
                          tintColor={colors.canvas}
                          size={9}
                        />
                      </View>
                    </Pressable>
                  );
                }
                return (
                  <View
                    key={i}
                    className="h-11 flex-1 items-center justify-center rounded-tile border border-dashed border-line bg-sunken/30"
                  />
                );
              })}
            </View>
          </View>
        )}

        {/* Live 4-move staging strip + filter when choosing moves */}
        {isMultiMove && (
          <>
            <View className="gap-2 rounded-card bg-surface p-3">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="text-caption font-semibold text-ink-muted">
                  Moves ({stagedMoveIds.length}/{MAX_MOVES})
                </Text>
                <Pressable
                  onPress={commitMoves}
                  className={`h-8 flex-row items-center gap-1 rounded-full px-3.5 active:opacity-75 ${
                    movesChanged ? "bg-accent" : "bg-ink"
                  }`}
                >
                  <Text
                    className={`text-caption font-bold ${
                      movesChanged ? "text-on-accent" : "text-canvas"
                    }`}
                  >
                    Done
                  </Text>
                </Pressable>
              </View>
              <View className="flex-row flex-wrap gap-1.5">
                {Array.from({ length: MAX_MOVES }, (_, i) => {
                  const id = stagedMoveIds[i];
                  const mv = id !== undefined ? allMoveMap.get(id) : undefined;
                  if (!mv) {
                    return (
                      <View
                        key={i}
                        className="h-8 w-[48.5%] items-center justify-center rounded-lg border border-dashed border-line"
                      >
                        <Text className="text-micro text-ink-subtle">
                          Empty slot
                        </Text>
                      </View>
                    );
                  }
                  return (
                    <Pressable
                      key={mv.id}
                      onPress={() =>
                        applyMoveIds(stagedMoveIds.filter((x) => x !== mv.id))
                      }
                      aria-label={`Remove ${mv.name}`}
                      className="h-8 w-[48.5%] flex-row items-center gap-1.5 rounded-lg bg-sunken pl-1.5 pr-2 active:opacity-60"
                    >
                      <TypeDot type={mv.type} size={16} />
                      <Text
                        className="flex-1 text-caption font-semibold text-ink"
                        numberOfLines={1}
                      >
                        {mv.name}
                      </Text>
                      <SymbolView
                        name={{ ios: "xmark", android: "close", web: "close" }}
                        tintColor={colors["ink-subtle"]}
                        size={12}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Segmented
              options={[
                { value: 0, label: "Moves it learns" },
                { value: 1, label: "All moves" },
              ]}
              value={allMoves ? 1 : 0}
              onChange={(v) => setAllMoves(v === 1)}
              fill
              small
            />
          </>
        )}
      </View>

      <FlatList
        data={shown}
        keyExtractor={(o) => o.key}
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerClassName="pb-10"
        ItemSeparatorComponent={() => <Divider className="ml-4" />}
        renderItem={({ item: o }) => {
          const isMoveSelected =
            isMultiMove && o.move ? stagedMoveSet.has(o.move.id) : false;
          const speciesCount =
            isMultiSpecies && o.species
              ? (stagedSpeciesCounts.get(o.species.id) ?? 0)
              : 0;
          const disabled = isMultiSpecies && remainingSpeciesSlots <= 0;

          return (
            <Pressable
              disabled={disabled}
              onPress={() => handleOptionPress(o)}
              className={`min-h-14 flex-row items-center gap-3 px-4 py-2 ${
                isMoveSelected ? "bg-accent/10" : ""
              } ${disabled ? "opacity-45" : "active:bg-sunken"}`}
            >
              {o.species ? (
                <Sprite id={o.species.id} size={40} game={team.game} />
              ) : o.move ? (
                <TypeDot type={o.move.type} size={26} />
              ) : o.itemId !== undefined && o.itemId !== null ? (
                <ItemIcon id={o.itemId} size={28} />
              ) : null}

              <View className="flex-1 gap-0.5">
                <Text className="text-body font-semibold text-ink">
                  {o.title}
                </Text>
                {o.detail && (
                  <Text className="text-caption text-ink-muted">
                    {o.detail}
                  </Text>
                )}
              </View>

              {isMoveSelected ? (
                <View className="h-6 w-6 items-center justify-center rounded-full bg-accent">
                  <SymbolView
                    name={{ ios: "checkmark", android: "check", web: "check" }}
                    tintColor={colors["on-accent"]}
                    size={13}
                  />
                </View>
              ) : speciesCount > 0 ? (
                <View className="rounded-full bg-accent px-2 py-0.5">
                  <Text
                    className="text-micro font-bold text-on-accent"
                    style={TABULAR}
                  >
                    +{speciesCount}
                  </Text>
                </View>
              ) : o.aside ? (
                <Text className="text-callout text-ink-muted" style={TABULAR}>
                  {o.aside}
                </Text>
              ) : null}
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <Text className="p-8 text-center text-body text-ink-muted">
            {field === "move" && !allMoves && !q
              ? "No moves recorded for this Pokémon in this game. Try “All moves”."
              : `Nothing matches “${query}”.`}
          </Text>
        }
      />
    </View>
  );
}
