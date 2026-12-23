import { SymbolView } from "expo-symbols";
import { useDeferredValue, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";

import { ModalCardMotion } from "@/components/motion";
import { Sprite } from "@/components/sprite";
import { Divider, Label, SearchField, Segmented } from "@/components/ui";
import { GIFT_KINDS, type NuzlockeLocation } from "@/db/nuzlocke-queries";
import type { PokemonListItem } from "@/db/queries";
import type { Game } from "@/db/schema";
import { confirmAction } from "@/lib/confirm";
import {
  isDupeSpecies,
  MAX_PARTY_SIZE,
  type EncounterPlacement,
  type EncounterStatus,
  type NuzlockeEncounter,
  type NuzlockeRules,
} from "@/lib/nuzlocke";
import { useColors } from "@/theme/theme";

const STATUS_OPTIONS: { value: EncounterStatus; label: string }[] = [
  { value: "caught", label: "Caught" },
  { value: "gift", label: "Gift" },
  { value: "missed", label: "Missed" },
];

const PLACEMENT_OPTIONS: { value: EncounterPlacement; label: string }[] = [
  { value: "party", label: "Party" },
  { value: "box", label: "PC Box" },
  { value: "dead", label: "Fallen" },
];

/**
 * Modal for logging or editing a route's Nuzlocke encounter.
 * Shows the route's real species first (with Dupes Clause badges), plus
 * an optional search of every species for trades, eggs, or randomized runs.
 */
export function EncounterModal({
  visible,
  location,
  existing,
  game,
  rules,
  partyCount,
  allPokemon,
  caughtFamilies,
  familyOf,
  onClose,
  onSave,
  onClear,
}: {
  visible: boolean;
  location: NuzlockeLocation | null;
  existing: NuzlockeEncounter | null;
  game: Game;
  rules: NuzlockeRules;
  partyCount: number;
  allPokemon: PokemonListItem[];
  caughtFamilies: ReadonlySet<number>;
  familyOf: ReadonlyMap<number, number>;
  onClose: () => void;
  onSave: (encounter: Omit<NuzlockeEncounter, "metAt">) => void;
  onClear: (locationId: number) => void;
}) {
  return (
    <Modal
      visible={visible && location !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && location && (
        <EncounterModalContent
          key={`${location.id}:${existing?.metAt ?? "new"}`}
          location={location}
          existing={existing}
          game={game}
          rules={rules}
          partyCount={partyCount}
          allPokemon={allPokemon}
          caughtFamilies={caughtFamilies}
          familyOf={familyOf}
          onClose={onClose}
          onSave={onSave}
          onClear={onClear}
        />
      )}
    </Modal>
  );
}

function EncounterModalContent({
  location,
  existing,
  game,
  rules,
  partyCount,
  allPokemon,
  caughtFamilies,
  familyOf,
  onClose,
  onSave,
  onClear,
}: {
  location: NuzlockeLocation;
  existing: NuzlockeEncounter | null;
  game: Game;
  rules: NuzlockeRules;
  partyCount: number;
  allPokemon: PokemonListItem[];
  caughtFamilies: ReadonlySet<number>;
  familyOf: ReadonlyMap<number, number>;
  onClose: () => void;
  onSave: (encounter: Omit<NuzlockeEncounter, "metAt">) => void;
  onClear: (locationId: number) => void;
}) {
  const colors = useColors();
  const [status, setStatus] = useState<EncounterStatus>(
    existing?.status ??
      (GIFT_KINDS.includes(location.kind) ? "gift" : "caught"),
  );
  const [pokemonId, setPokemonId] = useState<number | null>(
    existing ? existing.pokemonId : (location.pokemonIds[0] ?? null),
  );
  const [userPickedSpecies, setUserPickedSpecies] = useState(Boolean(existing));
  const [nickname, setNickname] = useState(existing?.nickname ?? "");
  const [shiny, setShiny] = useState(existing?.shiny ?? false);
  const [placement, setPlacement] = useState<EncounterPlacement>(
    existing?.placement ?? (partyCount < MAX_PARTY_SIZE ? "party" : "box"),
  );
  const [causeOfDeath, setCauseOfDeath] = useState(
    existing?.causeOfDeath ?? "",
  );
  const [showAllSpecies, setShowAllSpecies] = useState(
    Boolean(
      existing?.pokemonId !== null &&
      existing?.pokemonId !== undefined &&
      !location.pokemonIds.includes(existing.pokemonId),
    ),
  );
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const byId = useMemo(
    () => new Map(allPokemon.map((p) => [p.id, p])),
    [allPokemon],
  );

  const routeSpecies = useMemo(() => {
    const list = location.pokemonIds
      .map((id) => byId.get(id))
      .filter((p): p is PokemonListItem => p !== undefined);
    if (!rules.dupesClause) return list;
    return [...list].sort(
      (a, b) =>
        Number(isDupeSpecies(a.id, caughtFamilies, familyOf)) -
        Number(isDupeSpecies(b.id, caughtFamilies, familyOf)),
    );
  }, [location, byId, rules.dupesClause, caughtFamilies, familyOf]);

  const displayedSpecies = useMemo(() => {
    if (!showAllSpecies) return routeSpecies;
    const q = deferredSearch.trim().toLowerCase();
    const list = q
      ? allPokemon.filter(
          (p) => p.name.toLowerCase().includes(q) || String(p.id) === q,
        )
      : allPokemon;
    return list.slice(0, 60);
  }, [showAllSpecies, routeSpecies, deferredSearch, allPokemon]);

  const speciesRows = useMemo(() => {
    const rows: PokemonListItem[][] = [];
    for (let i = 0; i < displayedSpecies.length; i += 3) {
      rows.push(displayedSpecies.slice(i, i + 3));
    }
    return rows;
  }, [displayedSpecies]);

  const handleStatusChange = (next: EncounterStatus) => {
    setStatus(next);
    if (next === "missed" && !userPickedSpecies) {
      setPokemonId(null);
    } else if (next !== "missed" && pokemonId === null && !userPickedSpecies) {
      setPokemonId(location.pokemonIds[0] ?? null);
    }
  };

  const selectedIsDupe =
    rules.dupesClause &&
    pokemonId !== null &&
    isDupeSpecies(pokemonId, caughtFamilies, familyOf);

  const canSave = status === "missed" || pokemonId !== null;

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      locationId: location.id,
      locationName: location.name,
      status,
      pokemonId: status === "missed" ? pokemonId : pokemonId!,
      nickname,
      placement: status === "missed" ? "box" : placement,
      shiny,
      causeOfDeath: placement === "dead" ? causeOfDeath : undefined,
    });
    onClose();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 items-center justify-center px-4 py-6"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
    >
      <Pressable
        onPress={onClose}
        aria-label="Close encounter modal"
        className="absolute inset-0"
      />
      <ModalCardMotion
        style={{ width: "100%", maxWidth: 420, maxHeight: "88%" }}
      >
        <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
          {/* Header */}
          <View className="flex-row items-center justify-between px-4 py-3.5">
            <View className="flex-1 pr-2">
              <Text
                className="text-headline font-bold text-ink"
                numberOfLines={2}
              >
                {location.name}
              </Text>
              <Text className="text-caption text-ink-subtle">
                {location.kind === "starter"
                  ? "Choose your starter Pokémon"
                  : `${routeSpecies.length} species in this area`}
              </Text>
            </View>
            <View className="flex-row items-center gap-2">
              {existing && (
                <Pressable
                  onPress={() => {
                    confirmAction({
                      title: `Clear ${location.name}?`,
                      message:
                        "Remove this recorded encounter from your Nuzlocke run?",
                      confirmLabel: "Clear",
                      onConfirm: () => {
                        onClear(location.id);
                        onClose();
                      },
                    });
                  }}
                  hitSlop={6}
                  className="rounded-full bg-sunken px-3 py-1.5 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-red-600 dark:text-red-400">
                    Clear
                  </Text>
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                hitSlop={6}
                className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors.ink}
                  size={15}
                />
              </Pressable>
            </View>
          </View>
          <Divider />

          <ScrollView
            contentContainerClassName="gap-4 p-4"
            keyboardShouldPersistTaps="handled"
          >
            {location.kind !== "starter" && (
              <Segmented
                options={STATUS_OPTIONS}
                value={status}
                onChange={handleStatusChange}
                fill
                small
              />
            )}

            {/* Species picker */}
            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <Label>
                  {status === "missed" ? "Species (optional)" : "Pokémon"}
                </Label>
                <Pressable
                  onPress={() => {
                    setShowAllSpecies((v) => !v);
                    setSearch("");
                  }}
                  hitSlop={6}
                  className="rounded-full bg-sunken px-2.5 py-1 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-ink-muted">
                    {showAllSpecies
                      ? "Route species"
                      : `All ${allPokemon.length}`}
                  </Text>
                </Pressable>
              </View>

              {showAllSpecies && (
                <SearchField
                  value={search}
                  onChange={setSearch}
                  placeholder="Search any Pokémon"
                  clearable
                />
              )}

              <View className="gap-1.5">
                {speciesRows.map((row, rowIdx) => (
                  <View key={rowIdx} className="flex-row gap-1.5">
                    {row.map((p) => {
                      const selected = pokemonId === p.id;
                      const dupe =
                        rules.dupesClause &&
                        isDupeSpecies(p.id, caughtFamilies, familyOf);
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            setUserPickedSpecies(true);
                            setPokemonId(
                              selected && status === "missed" ? null : p.id,
                            );
                          }}
                          className={`items-center rounded-tile px-1.5 py-1.5 active:opacity-75 ${
                            selected ? "bg-accent" : "bg-sunken"
                          } ${dupe && !selected ? "opacity-65" : ""}`}
                          style={{ flex: 1, flexBasis: 0 }}
                        >
                          <Sprite
                            id={p.id}
                            size={44}
                            game={game}
                            shiny={selected && shiny}
                          />
                          <Text
                            numberOfLines={1}
                            className={`text-caption font-semibold ${
                              selected ? "text-on-accent" : "text-ink"
                            }`}
                          >
                            {p.name}
                          </Text>
                          {dupe && (
                            <View
                              className={`mt-0.5 rounded px-1.5 py-0.5 ${
                                selected ? "bg-surface/25" : "bg-amber-500/20"
                              }`}
                            >
                              <Text
                                className={`text-[9px] font-bold uppercase ${
                                  selected
                                    ? "text-on-accent"
                                    : "text-amber-800 dark:text-amber-300"
                                }`}
                              >
                                Dupe
                              </Text>
                            </View>
                          )}
                        </Pressable>
                      );
                    })}
                    {row.length < 3 &&
                      Array.from({ length: 3 - row.length }, (_, k) => (
                        <View
                          key={`pad-${k}`}
                          style={{ flex: 1, flexBasis: 0 }}
                        />
                      ))}
                  </View>
                ))}
              </View>

              {showAllSpecies &&
                !deferredSearch.trim() &&
                allPokemon.length > 60 && (
                  <Text className="text-center text-micro text-ink-subtle">
                    Showing first 60 Pokémon — search above to find others.
                  </Text>
                )}

              {selectedIsDupe && status !== "missed" && (
                <View className="flex-row items-center gap-2 rounded-tile bg-sunken px-3 py-2">
                  <SymbolView
                    name={{
                      ios:
                        shiny && rules.shinyClause
                          ? "sparkles"
                          : "exclamationmark.triangle.fill",
                      android:
                        shiny && rules.shinyClause ? "auto_awesome" : "warning",
                      web:
                        shiny && rules.shinyClause ? "auto_awesome" : "warning",
                    }}
                    tintColor={
                      shiny && rules.shinyClause ? "#E2B33C" : colors.accent
                    }
                    size={15}
                  />
                  <Text className="flex-1 text-caption text-ink-muted">
                    {shiny && rules.shinyClause
                      ? "Shiny Clause active — allowed even though this line was already caught."
                      : "Dupes Clause: you already caught this evolution line in this run."}
                  </Text>
                </View>
              )}
            </View>

            {status !== "missed" && (
              <>
                <View className="gap-1.5">
                  <Label>Nickname</Label>
                  <TextInput
                    value={nickname}
                    onChangeText={setNickname}
                    placeholder={
                      pokemonId ? byId.get(pokemonId)?.name : "Nickname"
                    }
                    placeholderTextColor={colors["ink-subtle"]}
                    className="h-11 rounded-tile bg-sunken px-3 text-body text-ink"
                    style={{
                      paddingVertical: 0,
                      includeFontPadding: false,
                      textAlignVertical: "center",
                    }}
                  />
                </View>

                <View className="gap-1.5">
                  <Label>Placement</Label>
                  <Segmented
                    options={PLACEMENT_OPTIONS}
                    value={placement}
                    onChange={setPlacement}
                    fill
                    small
                  />
                  {placement === "party" &&
                    partyCount >= MAX_PARTY_SIZE &&
                    existing?.placement !== "party" && (
                      <Text className="text-caption text-ink-subtle">
                        Party is full (6/6) — will be sent to PC Box
                        automatically.
                      </Text>
                    )}
                </View>

                {placement === "dead" && (
                  <View className="gap-1.5">
                    <Label>Cause of death</Label>
                    <TextInput
                      value={causeOfDeath}
                      onChangeText={setCauseOfDeath}
                      placeholder="e.g. Wattson's Magneton SonicBoom"
                      placeholderTextColor={colors["ink-subtle"]}
                      className="h-11 rounded-tile bg-sunken px-3 text-body text-ink"
                      style={{
                        paddingVertical: 0,
                        includeFontPadding: false,
                        textAlignVertical: "center",
                      }}
                    />
                  </View>
                )}

                <View className="flex-row items-center justify-between rounded-tile bg-sunken/70 px-3 py-2">
                  <View className="flex-row items-center gap-2">
                    <SymbolView
                      name={{
                        ios: "sparkles",
                        android: "auto_awesome",
                        web: "auto_awesome",
                      }}
                      tintColor={shiny ? "#E2B33C" : colors["ink-subtle"]}
                      size={16}
                    />
                    <Text className="text-callout font-semibold text-ink">
                      Shiny encounter
                    </Text>
                  </View>
                  <Switch
                    value={shiny}
                    onValueChange={setShiny}
                    trackColor={{ false: colors.line, true: "#E2B33C" }}
                    thumbColor="#FFFFFF"
                  />
                </View>
              </>
            )}
          </ScrollView>

          {/* Sticky Save Footer */}
          <Divider />
          <View className="p-3.5">
            <Pressable
              onPress={handleSave}
              disabled={!canSave}
              className={`h-12 items-center justify-center rounded-tile active:opacity-80 ${
                canSave ? "bg-accent" : "bg-sunken"
              }`}
            >
              <Text
                className={`text-body font-bold ${
                  canSave ? "text-on-accent" : "text-ink-subtle"
                }`}
              >
                {existing ? "Save Changes" : "Save Encounter"}
              </Text>
            </Pressable>
          </View>
        </View>
      </ModalCardMotion>
    </KeyboardAvoidingView>
  );
}
