import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Divider, Label, SearchField, Tag } from "@/components/ui";
import { useDb } from "@/db";
import {
  getBreedableGoalIds,
  getBreedingGoalMeta,
} from "@/db/breeding-queries";
import type { Game, Stat } from "@/db/schema";
import { listNatures, listSpecies } from "@/db/team-queries";
import { formatEggGroups } from "@/lib/breeding";
import { toggleStatInList, type BreedingGoal } from "@/lib/breeding-goals";
import { GAME_INFO } from "@/lib/games";
import { DISPLAY_STATS, STAT_SHORT } from "@/lib/stat-labels";
import { natureEffect } from "@/lib/team-labels";
import { useColors } from "@/theme/theme";

export type BreedingGoalInput = Pick<
  BreedingGoal,
  "pokemonId" | "game" | "natureId" | "eggMoveIds" | "targetIvs"
>;

type Props = {
  visible: boolean;
  game: Game;
  editing: BreedingGoal | null;
  onClose: () => void;
  onSave: (input: BreedingGoalInput) => void;
};

/** Modal to create or edit a Goal Pokémon breeding plan. */
export function GoalModal({ visible, game, editing, onClose, onSave }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && (
        <GoalModalContent
          key={editing ? editing.id : `new:${game}`}
          game={editing ? editing.game : game}
          editing={editing}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Modal>
  );
}

function GoalModalContent({
  game,
  editing,
  onClose,
  onSave,
}: {
  game: Game;
  editing: BreedingGoal | null;
  onClose: () => void;
  onSave: (input: BreedingGoalInput) => void;
}) {
  const db = useDb();
  const colors = useColors();

  const allSpecies = useMemo(() => listSpecies(db), [db]);
  const breedableIds = useMemo(() => getBreedableGoalIds(db), [db]);
  const allNatures = useMemo(() => listNatures(db), [db]);

  const [pokemonId, setPokemonId] = useState<number | null>(
    editing?.pokemonId ?? null,
  );
  const [pickingSpecies, setPickingSpecies] = useState(editing === null);
  const [speciesQuery, setSpeciesQuery] = useState("");
  const [natureId, setNatureId] = useState<number | null>(
    editing?.natureId ?? null,
  );
  const [eggMoveIds, setEggMoveIds] = useState<number[]>(
    editing?.eggMoveIds ?? [],
  );
  const [targetIvs, setTargetIvs] = useState<Stat[]>(editing?.targetIvs ?? []);

  const meta = useMemo(
    () =>
      pokemonId !== null ? getBreedingGoalMeta(db, pokemonId, game) : null,
    [db, pokemonId, game],
  );

  const filteredSpecies = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (!q) return allSpecies;
    return allSpecies.filter(
      (s) => s.name.toLowerCase().includes(q) || String(s.id) === q,
    );
  }, [allSpecies, speciesQuery]);

  const selectedNature = useMemo(
    () => allNatures.find((n) => n.id === natureId) ?? null,
    [allNatures, natureId],
  );

  const selectSpecies = (id: number) => {
    setPokemonId(id);
    setPickingSpecies(false);
    setSpeciesQuery("");
    const nextMeta = getBreedingGoalMeta(db, id, game);
    const validMoves = new Set((nextMeta?.eggMoves ?? []).map((m) => m.id));
    setEggMoveIds((prev) => prev.filter((mId) => validMoves.has(mId)));
  };

  const toggleEggMove = (moveId: number) => {
    setEggMoveIds((prev) =>
      prev.includes(moveId)
        ? prev.filter((id) => id !== moveId)
        : [...prev, moveId],
    );
  };

  const canSave = pokemonId !== null && Boolean(meta?.canBreed);

  const handleSave = () => {
    if (!canSave || pokemonId === null) return;
    onSave({
      pokemonId,
      game,
      natureId,
      eggMoveIds,
      targetIvs,
    });
    onClose();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1"
    >
      <View
        className="flex-1 items-center justify-center px-4 py-8"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
      >
        <Pressable
          onPress={onClose}
          aria-label="Dismiss goal modal"
          className="absolute inset-0"
        />
        <ModalCardMotion
          style={{ width: "100%", maxWidth: 440, maxHeight: "88%" }}
        >
          <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
            {/* Header */}
            <View className="flex-row items-center justify-between gap-3 px-4 pb-3 pt-4">
              <View className="flex-1 gap-0.5">
                <Text className="text-title font-bold text-ink">
                  {editing ? "Edit Breeding Goal" : "New Breeding Goal"}
                </Text>
                <Text className="text-caption text-ink-muted">
                  {GAME_INFO[game].name} · Egg groups, moves, nature &amp; IV
                  odds
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                aria-label="Close goal modal"
                className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors.ink}
                  size={14}
                />
              </Pressable>
            </View>

            <Divider />

            {pickingSpecies || !meta ? (
              <View className="flex-shrink px-4 py-3">
                <View className="flex-row items-center justify-between pb-2">
                  <Label>Choose Goal Pokémon</Label>
                  {meta && (
                    <Pressable
                      onPress={() => {
                        setPickingSpecies(false);
                        setSpeciesQuery("");
                      }}
                      className="rounded-full bg-sunken px-2.5 py-1 active:opacity-70"
                    >
                      <Text className="text-micro font-semibold text-accent">
                        Back
                      </Text>
                    </Pressable>
                  )}
                </View>
                <View className="pb-2.5">
                  <SearchField
                    value={speciesQuery}
                    onChange={setSpeciesQuery}
                    placeholder="Search Pokémon (e.g. Salamence, Metagross)…"
                    clearable
                  />
                </View>
                <FlatList
                  data={filteredSpecies}
                  keyExtractor={(item) => String(item.id)}
                  style={{ flexGrow: 0, flexShrink: 1 }}
                  className="rounded-tile bg-sunken/60"
                  keyboardShouldPersistTaps="handled"
                  initialNumToRender={16}
                  maxToRenderPerBatch={24}
                  windowSize={5}
                  ItemSeparatorComponent={() => <Divider className="ml-14" />}
                  ListEmptyComponent={
                    <Text className="px-4 py-6 text-center text-caption text-ink-muted">
                      No Pokémon match “{speciesQuery}”.
                    </Text>
                  }
                  renderItem={({ item: s }) => {
                    const breedable = breedableIds.has(s.id);
                    return (
                      <Pressable
                        onPress={() => selectSpecies(s.id)}
                        className={`flex-row items-center gap-2.5 px-3 py-2 active:bg-sunken ${
                          breedable ? "" : "opacity-55"
                        }`}
                      >
                        <Sprite id={s.id} size={34} game={game} />
                        <Text className="flex-1 text-callout font-semibold text-ink">
                          {s.name}
                        </Text>
                        {!breedable && <Tag>Can’t breed</Tag>}
                        <View className="flex-row items-center gap-1">
                          <TypeDot type={s.type1} size={16} />
                          {s.type2 && <TypeDot type={s.type2} size={16} />}
                        </View>
                      </Pressable>
                    );
                  }}
                />
              </View>
            ) : (
              <ScrollView
                className="px-4"
                style={{ flexGrow: 0, flexShrink: 1 }}
                contentContainerClassName="gap-5 py-4"
                keyboardShouldPersistTaps="handled"
              >
                {/* 1. Selected species */}
                <View className="gap-2">
                  <Label>Goal Pokémon</Label>
                  <View className="flex-row items-center gap-3 rounded-tile bg-sunken/70 p-2.5">
                    <Sprite id={meta.species.id} size={46} game={game} />
                    <View className="flex-1 gap-0.5">
                      <Text className="text-body font-bold text-ink">
                        {meta.species.name}
                      </Text>
                      <Text className="text-caption text-ink-muted">
                        {meta.canBreed
                          ? meta.dittoOnly
                            ? "Ditto only"
                            : formatEggGroups(meta.eggGroups)
                          : meta.species.eggGroup1 === "ditto"
                            ? "Cannot hatch Ditto eggs"
                            : "Cannot breed (Undiscovered)"}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setPickingSpecies(true)}
                      className="rounded-full bg-surface px-3 py-1.5 active:opacity-70"
                    >
                      <Text className="text-caption font-semibold text-accent">
                        Change
                      </Text>
                    </Pressable>
                  </View>

                  {meta.canBreed && meta.parentNote && (
                    <View className="flex-row items-start gap-2 rounded-tile bg-accent/10 px-3 py-2">
                      <SymbolView
                        name={{
                          ios: "lightbulb.fill",
                          android: "lightbulb",
                          web: "lightbulb",
                        }}
                        tintColor={colors.accent}
                        size={15}
                      />
                      <Text className="flex-1 text-caption text-ink">
                        {meta.parentNote}
                      </Text>
                    </View>
                  )}

                  {!meta.canBreed && (
                    <View className="flex-row items-start gap-2 rounded-tile bg-red-500/10 px-3 py-2">
                      <SymbolView
                        name={{
                          ios: "exclamationmark.triangle.fill",
                          android: "warning",
                          web: "warning",
                        }}
                        tintColor="#EF4444"
                        size={16}
                      />
                      <Text className="flex-1 text-caption text-red-500">
                        {meta.species.eggGroup1 === "ditto"
                          ? "Ditto can breed with other Pokémon, but cannot produce Ditto eggs in Gen 3. Pick another Pokémon."
                          : `${meta.species.name} is in the Undiscovered Egg Group and cannot produce eggs in Gen 3. Pick another Pokémon.`}
                      </Text>
                    </View>
                  )}
                </View>

                {meta?.canBreed && (
                  <>
                    {/* 2. Target Perfect IVs */}
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Label>Target Perfect IVs (31)</Label>
                        <Text className="text-micro font-medium text-ink-subtle">
                          {targetIvs.length === 0
                            ? "Optional"
                            : `${targetIvs.length} selected`}
                        </Text>
                      </View>
                      <View className="gap-2">
                        {[
                          DISPLAY_STATS.slice(0, 3),
                          DISPLAY_STATS.slice(3, 6),
                        ].map((row, rowIdx) => (
                          <View key={rowIdx} className="flex-row gap-2">
                            {row.map((stat) => {
                              const active = targetIvs.includes(stat);
                              return (
                                <Pressable
                                  key={stat}
                                  onPress={() =>
                                    setTargetIvs((prev) =>
                                      toggleStatInList(prev, stat),
                                    )
                                  }
                                  role="checkbox"
                                  aria-checked={active}
                                  className={`flex-1 items-center justify-center rounded-tile py-2.5 active:opacity-70 ${
                                    active ? "bg-accent" : "bg-sunken"
                                  }`}
                                >
                                  <Text
                                    className={`text-callout font-bold ${
                                      active ? "text-on-accent" : "text-ink"
                                    }`}
                                  >
                                    {STAT_SHORT[stat]}
                                  </Text>
                                  <Text
                                    className={`text-micro ${
                                      active
                                        ? "text-on-accent/80"
                                        : "text-ink-subtle"
                                    }`}
                                  >
                                    31 IV
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        ))}
                      </View>
                      <Text className="text-micro text-ink-subtle">
                        Usually 3 stats (e.g. Atk, SpA, Spe or HP, Atk, Spe) for
                        a Gen 3 Battle Frontier team.
                      </Text>
                    </View>

                    {/* 3. Target Nature */}
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Label>Target Nature</Label>
                        <Text className="text-micro font-medium text-ink-subtle">
                          {selectedNature
                            ? `${selectedNature.name} (${natureEffect(selectedNature)})`
                            : "Any"}
                        </Text>
                      </View>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        style={{ flexGrow: 0 }}
                        contentContainerClassName="gap-2"
                      >
                        <Pressable
                          onPress={() => setNatureId(null)}
                          className={`min-w-[78px] items-center justify-center rounded-tile px-3 py-2 active:opacity-70 ${
                            natureId === null ? "bg-accent" : "bg-sunken"
                          }`}
                        >
                          <Text
                            className={`text-caption font-bold ${
                              natureId === null ? "text-on-accent" : "text-ink"
                            }`}
                          >
                            Any
                          </Text>
                          <Text
                            className={`text-micro ${
                              natureId === null
                                ? "text-on-accent/80"
                                : "text-ink-subtle"
                            }`}
                          >
                            Optional
                          </Text>
                        </Pressable>
                        {allNatures.map((n) => {
                          const active = n.id === natureId;
                          const effect = natureEffect(n);
                          return (
                            <Pressable
                              key={n.id}
                              onPress={() => setNatureId(n.id)}
                              className={`min-w-[88px] items-center justify-center rounded-tile px-3 py-2 active:opacity-70 ${
                                active ? "bg-accent" : "bg-sunken"
                              }`}
                            >
                              <Text
                                className={`text-caption font-bold ${
                                  active ? "text-on-accent" : "text-ink"
                                }`}
                              >
                                {n.name}
                              </Text>
                              <Text
                                className={`text-micro ${
                                  active
                                    ? "text-on-accent/80"
                                    : "text-ink-subtle"
                                }`}
                              >
                                {effect === "No stat change"
                                  ? "Neutral"
                                  : effect}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>

                    {/* 4. Egg Moves (optional) */}
                    {meta.eggMoves.length > 0 && (
                      <View className="gap-2">
                        <View className="flex-row items-center justify-between">
                          <Label>Egg Moves</Label>
                          <Text className="text-micro font-medium text-ink-subtle">
                            {eggMoveIds.length === 0
                              ? "Optional"
                              : `${eggMoveIds.length} selected`}
                          </Text>
                        </View>
                        <View className="flex-row flex-wrap gap-1.5">
                          {meta.eggMoves.map((m) => {
                            const active = eggMoveIds.includes(m.id);
                            return (
                              <Pressable
                                key={m.id}
                                onPress={() => toggleEggMove(m.id)}
                                role="checkbox"
                                aria-checked={active}
                                className={`flex-row items-center gap-1.5 rounded-full py-1.5 pl-1.5 pr-3 active:opacity-70 ${
                                  active ? "bg-accent" : "bg-sunken"
                                }`}
                              >
                                <TypeDot type={m.type} size={18} />
                                <Text
                                  className={`text-caption font-semibold ${
                                    active ? "text-on-accent" : "text-ink"
                                  }`}
                                >
                                  {m.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    )}
                  </>
                )}
              </ScrollView>
            )}

            {!(pickingSpecies || !meta) && (
              <>
                <Divider />

                {/* Footer */}
                <View className="p-4">
                  <Pressable
                    onPress={handleSave}
                    disabled={!canSave}
                    role="button"
                    aria-disabled={!canSave}
                    className={`h-11 items-center justify-center rounded-tile bg-accent active:opacity-75 ${
                      !canSave ? "opacity-40" : ""
                    }`}
                  >
                    <Text className="text-body font-bold text-on-accent">
                      {editing ? "Save Changes" : "Create Goal"}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </ModalCardMotion>
      </View>
    </KeyboardAvoidingView>
  );
}
