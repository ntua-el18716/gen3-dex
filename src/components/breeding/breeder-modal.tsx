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
  TextInput,
  View,
} from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Divider, Label, SearchField } from "@/components/ui";
import { useDb } from "@/db";
import { getBreedingSpeciesMap } from "@/db/breeding-queries";
import type { Game, Stat } from "@/db/schema";
import { listNatures, listSpecies } from "@/db/team-queries";
import { DITTO_ID, formatEggGroups } from "@/lib/breeding";
import {
  allowedBreederGenders,
  defaultBreederGender,
  toggleStatInList,
  type BreederGender,
  type SavedBreeder,
} from "@/lib/breeding-goals";
import { DISPLAY_STATS, STAT_SHORT } from "@/lib/stat-labels";
import { natureEffect } from "@/lib/team-labels";
import { useColors } from "@/theme/theme";

export type SavedBreederInput = Pick<
  SavedBreeder,
  "pokemonId" | "gender" | "perfectIvs" | "natureId" | "note"
>;

export type BreederPrefill = {
  pokemonId: number;
  gender?: BreederGender;
  perfectIvs?: Stat[];
  natureId?: number | null;
  note?: string;
};

type Props = {
  visible: boolean;
  game: Game;
  editing: SavedBreeder | null;
  prefill?: BreederPrefill | null;
  onClose: () => void;
  onSave: (input: SavedBreederInput) => void;
};

const GENDER_LABEL: Record<BreederGender, string> = {
  male: "♂ Male",
  female: "♀ Female",
  genderless: "Genderless",
};

/** Modal to save or edit a Pokémon you own with perfect (31) IVs in your Breeders Box. */
export function BreederModal({
  visible,
  game,
  editing,
  prefill = null,
  onClose,
  onSave,
}: Props) {
  const mountKey = editing
    ? editing.id
    : prefill
      ? `prefill:${prefill.pokemonId}:${(prefill.perfectIvs ?? []).join(",")}`
      : "new";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && (
        <BreederModalContent
          key={mountKey}
          game={game}
          editing={editing}
          prefill={prefill}
          onClose={onClose}
          onSave={onSave}
        />
      )}
    </Modal>
  );
}

function BreederModalContent({
  game,
  editing,
  prefill,
  onClose,
  onSave,
}: {
  game: Game;
  editing: SavedBreeder | null;
  prefill: BreederPrefill | null;
  onClose: () => void;
  onSave: (input: SavedBreederInput) => void;
}) {
  const db = useDb();
  const colors = useColors();

  const allSpecies = useMemo(() => listSpecies(db), [db]);
  const speciesMap = useMemo(() => getBreedingSpeciesMap(db), [db]);
  const allNatures = useMemo(() => listNatures(db), [db]);

  const initialPokemonId = editing?.pokemonId ?? prefill?.pokemonId ?? null;
  const initialSpecies =
    initialPokemonId !== null
      ? (speciesMap.get(initialPokemonId) ?? null)
      : null;

  const [pokemonId, setPokemonId] = useState<number | null>(initialPokemonId);
  const [pickingSpecies, setPickingSpecies] = useState(
    initialPokemonId === null,
  );
  const [speciesQuery, setSpeciesQuery] = useState("");
  const [gender, setGender] = useState<BreederGender>(() => {
    if (editing) return editing.gender;
    if (prefill?.gender) return prefill.gender;
    return initialSpecies
      ? defaultBreederGender(initialSpecies.genderRatio)
      : "male";
  });
  const [perfectIvs, setPerfectIvs] = useState<Stat[]>(
    editing?.perfectIvs ?? prefill?.perfectIvs ?? [],
  );
  const [natureId, setNatureId] = useState<number | null>(
    editing?.natureId ?? prefill?.natureId ?? null,
  );
  const [note, setNote] = useState(editing?.note ?? prefill?.note ?? "");

  const selectedSpecies =
    pokemonId !== null ? (speciesMap.get(pokemonId) ?? null) : null;

  const isDitto = pokemonId === DITTO_ID;
  const breedableEggGroups = useMemo(() => {
    if (!selectedSpecies) return [];
    return [selectedSpecies.eggGroup1, selectedSpecies.eggGroup2].filter(
      (g): g is NonNullable<typeof g> =>
        g !== null && g !== "undiscovered" && g !== "ditto",
    );
  }, [selectedSpecies]);

  const canBreedSpecies =
    selectedSpecies !== null && (isDitto || breedableEggGroups.length > 0);

  const allowedGenders = selectedSpecies
    ? allowedBreederGenders(selectedSpecies.genderRatio)
    : (["male", "female"] as BreederGender[]);

  const filteredSpecies = useMemo(() => {
    const q = speciesQuery.trim().toLowerCase();
    if (q) {
      return allSpecies.filter(
        (s) => s.name.toLowerCase().includes(q) || String(s.id) === q,
      );
    }
    return [
      // Put Ditto first in the unfiltered list since it's the #1 breeder to save.
      ...allSpecies.filter((s) => s.id === DITTO_ID),
      ...allSpecies.filter((s) => s.id !== DITTO_ID),
    ];
  }, [allSpecies, speciesQuery]);

  const selectedNature = useMemo(
    () => allNatures.find((n) => n.id === natureId) ?? null,
    [allNatures, natureId],
  );

  const selectSpecies = (id: number) => {
    setPokemonId(id);
    setPickingSpecies(false);
    setSpeciesQuery("");
    const meta = speciesMap.get(id);
    if (meta) {
      setGender(defaultBreederGender(meta.genderRatio));
    }
  };

  const canSave =
    pokemonId !== null && canBreedSpecies && perfectIvs.length > 0;

  const handleSave = () => {
    if (!canSave || pokemonId === null) return;
    onSave({
      pokemonId,
      gender,
      perfectIvs,
      natureId,
      note: note.trim(),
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
          aria-label="Dismiss breeder modal"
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
                  {editing ? "Edit 31-IV Breeder" : "Save 31-IV Breeder"}
                </Text>
                <Text className="text-caption text-ink-muted">
                  Track males, females &amp; Dittos with perfect IVs
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={8}
                aria-label="Close breeder modal"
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

            {pickingSpecies || !selectedSpecies ? (
              <View className="flex-shrink px-4 py-3">
                <View className="flex-row items-center justify-between pb-2">
                  <Label>Choose Pokémon</Label>
                  {selectedSpecies && (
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
                    placeholder="Search Pokémon (e.g. Ditto, Magikarp, Whismur)…"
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
                    const info = speciesMap.get(s.id);
                    const groups =
                      s.id === DITTO_ID
                        ? "Ditto (Any)"
                        : info && info.eggGroup1 !== "undiscovered"
                          ? formatEggGroups(
                              [info.eggGroup1, info.eggGroup2].filter(
                                (g): g is NonNullable<typeof g> => g !== null,
                              ),
                            )
                          : "Undiscovered";
                    return (
                      <Pressable
                        onPress={() => selectSpecies(s.id)}
                        className="flex-row items-center gap-2.5 px-3 py-2 active:bg-sunken"
                      >
                        <Sprite id={s.id} size={34} game={game} />
                        <View className="flex-1">
                          <Text className="text-callout font-semibold text-ink">
                            {s.name}
                          </Text>
                          <Text className="text-micro text-ink-subtle">
                            {groups}
                          </Text>
                        </View>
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
                  <Label>Pokémon</Label>
                  <View className="flex-row items-center gap-3 rounded-tile bg-sunken/70 p-2.5">
                    <Sprite id={selectedSpecies.id} size={46} game={game} />
                    <View className="flex-1 gap-0.5">
                      <Text className="text-body font-bold text-ink">
                        {selectedSpecies.name}
                      </Text>
                      <Text className="text-caption text-ink-muted">
                        {isDitto
                          ? "Ditto · Breeds with any Egg Group"
                          : breedableEggGroups.length > 0
                            ? formatEggGroups(breedableEggGroups)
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

                  {!canBreedSpecies && (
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
                        {selectedSpecies.name} is in the Undiscovered Egg Group
                        and cannot breed in Gen 3.
                      </Text>
                    </View>
                  )}
                </View>

                {canBreedSpecies && (
                  <>
                    {/* 2. Gender */}
                    {allowedGenders.length > 1 && (
                      <View className="gap-2">
                        <Label>Gender</Label>
                        <View className="flex-row gap-2">
                          {allowedGenders.map((g) => {
                            const active = gender === g;
                            return (
                              <Pressable
                                key={g}
                                onPress={() => setGender(g)}
                                role="radio"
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
                                  {GENDER_LABEL[g]}
                                </Text>
                                <Text
                                  className={`text-micro ${
                                    active
                                      ? "text-on-accent/80"
                                      : "text-ink-subtle"
                                  }`}
                                >
                                  {g === "male"
                                    ? "Covers Egg Group"
                                    : "Same line / Everstone"}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    {/* 3. Perfect IVs (31) */}
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Label>Perfect IVs (31)</Label>
                        <Text className="text-micro font-medium text-ink-subtle">
                          {perfectIvs.length === 0
                            ? "Pick at least 1"
                            : `${perfectIvs.length}×31`}
                        </Text>
                      </View>
                      <View className="gap-2">
                        {[
                          DISPLAY_STATS.slice(0, 3),
                          DISPLAY_STATS.slice(3, 6),
                        ].map((row, rowIdx) => (
                          <View key={rowIdx} className="flex-row gap-2">
                            {row.map((stat) => {
                              const active = perfectIvs.includes(stat);
                              return (
                                <Pressable
                                  key={stat}
                                  onPress={() =>
                                    setPerfectIvs((prev) =>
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
                    </View>

                    {/* 4. Nature (optional, great for Ditto / Mothers in Emerald) */}
                    <View className="gap-2">
                      <View className="flex-row items-center justify-between">
                        <Label>Nature (Optional)</Label>
                        <Text className="text-micro font-medium text-ink-subtle">
                          {selectedNature
                            ? `${selectedNature.name} (${natureEffect(selectedNature)})`
                            : "Not set"}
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
                            None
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

                    {/* 5. Optional note */}
                    <View className="gap-2">
                      <Label>Note (Optional)</Label>
                      <TextInput
                        value={note}
                        onChangeText={setNote}
                        placeholder="e.g. Box 4, knows Dragon Dance…"
                        placeholderTextColor={colors["ink-subtle"]}
                        className="h-11 rounded-tile bg-sunken px-3 text-body text-ink outline-none"
                        style={{
                          paddingVertical: 0,
                          includeFontPadding: false,
                          textAlignVertical: "center",
                        }}
                      />
                    </View>
                  </>
                )}
              </ScrollView>
            )}

            {!(pickingSpecies || !selectedSpecies) && (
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
                      {editing ? "Save Changes" : "Save to Breeders Box"}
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
