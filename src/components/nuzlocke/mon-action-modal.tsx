import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import {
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
import { TypeBadge } from "@/components/type-badge";
import { Divider, Label } from "@/components/ui";
import type { EvolutionNext } from "@/db/nuzlocke-queries";
import type { PokemonListItem } from "@/db/queries";
import type { Game } from "@/db/schema";
import {
  MAX_PARTY_SIZE,
  type EncounterPlacement,
  type NuzlockeEncounter,
} from "@/lib/nuzlocke";
import { useCurrentGame } from "@/state/current-game";
import { useColors } from "@/theme/theme";

/** Quick actions for a caught Pokémon in Party, Box, or Graveyard. */
export function MonActionModal({
  visible,
  encounter,
  species,
  game,
  partyCount,
  nextEvolutions,
  onClose,
  onMove,
  onEvolve,
  onEditRoute,
}: {
  visible: boolean;
  encounter: NuzlockeEncounter | null;
  species: PokemonListItem | null;
  game: Game;
  partyCount: number;
  nextEvolutions: EvolutionNext[];
  onClose: () => void;
  onMove: (placement: EncounterPlacement, causeOfDeath?: string) => void;
  onEvolve: (nextId: number) => void;
  onEditRoute: () => void;
}) {
  return (
    <Modal
      visible={visible && encounter !== null && species !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && encounter && species && (
        <MonActionContent
          key={`${encounter.locationId}:${species.id}:${encounter.placement}`}
          encounter={encounter}
          species={species}
          game={game}
          partyCount={partyCount}
          nextEvolutions={nextEvolutions}
          onClose={onClose}
          onMove={onMove}
          onEvolve={onEvolve}
          onEditRoute={onEditRoute}
        />
      )}
    </Modal>
  );
}

function MonActionContent({
  encounter,
  species,
  game,
  partyCount,
  nextEvolutions,
  onClose,
  onMove,
  onEvolve,
  onEditRoute,
}: {
  encounter: NuzlockeEncounter;
  species: PokemonListItem;
  game: Game;
  partyCount: number;
  nextEvolutions: EvolutionNext[];
  onClose: () => void;
  onMove: (placement: EncounterPlacement, causeOfDeath?: string) => void;
  onEvolve: (nextId: number) => void;
  onEditRoute: () => void;
}) {
  const colors = useColors();
  const { setGame } = useCurrentGame();
  const [markingDead, setMarkingDead] = useState(false);
  const [cause, setCause] = useState(encounter.causeOfDeath ?? "");

  const partyFull =
    encounter.placement !== "party" && partyCount >= MAX_PARTY_SIZE;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 items-center justify-center px-4 py-6"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
    >
      <Pressable
        onPress={onClose}
        aria-label="Close Pokémon actions"
        className="absolute inset-0"
      />
      <ModalCardMotion
        style={{ width: "100%", maxWidth: 380, maxHeight: "88%" }}
      >
        <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
          <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
            {/* Hero */}
            <View className="flex-row items-center gap-3 p-4">
              <View
                style={{ opacity: encounter.placement === "dead" ? 0.5 : 1 }}
              >
                <Sprite
                  id={species.id}
                  size={68}
                  game={game}
                  shiny={encounter.shiny}
                />
              </View>
              <View className="flex-1 gap-1">
                <Text className="text-headline font-bold text-ink">
                  {encounter.nickname || species.name}
                </Text>
                <Text className="text-caption text-ink-muted">
                  {encounter.nickname ? `${species.name} · ` : ""}
                  Met at {encounter.locationName}
                </Text>
                <View className="flex-row gap-1 pt-0.5">
                  <TypeBadge type={species.type1} small />
                  {species.type2 && <TypeBadge type={species.type2} small />}
                </View>
              </View>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                className="h-8 w-8 items-center justify-center self-start rounded-full bg-sunken active:opacity-70"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors.ink}
                  size={15}
                />
              </Pressable>
            </View>
            <Divider />

            <View className="gap-3 p-4">
              {encounter.placement === "dead" && encounter.causeOfDeath && (
                <View className="rounded-tile bg-sunken px-3 py-2">
                  <Text className="text-caption text-ink-muted">
                    Fallen: {encounter.causeOfDeath}
                  </Text>
                </View>
              )}

              {/* 1-tap Evolve */}
              {encounter.placement !== "dead" && nextEvolutions.length > 0 && (
                <View className="gap-1.5">
                  <Label>Evolve</Label>
                  <View className="flex-row flex-wrap gap-2">
                    {nextEvolutions.map((evo) => (
                      <Pressable
                        key={evo.id}
                        onPress={() => {
                          onEvolve(evo.id);
                          onClose();
                        }}
                        className="flex-row items-center gap-1.5 rounded-tile bg-sunken py-1 pl-1.5 pr-3 active:opacity-70"
                      >
                        <Sprite
                          id={evo.id}
                          size={32}
                          game={game}
                          shiny={encounter.shiny}
                        />
                        <Text className="text-callout font-semibold text-ink">
                          {evo.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )}

              {markingDead ? (
                <View className="gap-2.5">
                  <Label>Cause of death (optional)</Label>
                  <TextInput
                    value={cause}
                    onChangeText={setCause}
                    placeholder="e.g. Norman's Slaking Facade"
                    placeholderTextColor={colors["ink-subtle"]}
                    autoFocus
                    className="h-11 rounded-tile bg-sunken px-3 text-body text-ink"
                    style={{
                      paddingVertical: 0,
                      includeFontPadding: false,
                      textAlignVertical: "center",
                    }}
                  />
                  <View className="flex-row gap-2">
                    <Pressable
                      onPress={() => setMarkingDead(false)}
                      style={{ flex: 1, flexBasis: 0 }}
                      className="h-11 items-center justify-center rounded-tile bg-sunken px-2 active:opacity-70"
                    >
                      <Text
                        className="text-callout font-semibold text-ink"
                        numberOfLines={1}
                      >
                        Cancel
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        onMove("dead", cause);
                        onClose();
                      }}
                      style={{ flex: 1, flexBasis: 0 }}
                      className="h-11 items-center justify-center rounded-tile bg-red-500 px-2 active:opacity-80"
                    >
                      <Text
                        className="text-callout font-bold text-white"
                        numberOfLines={1}
                      >
                        Mark Fallen
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <View className="gap-2">
                  {encounter.placement === "party" && (
                    <ActionButton
                      icon={{ ios: "archivebox", android: "inventory_2" }}
                      label="Move to PC Box"
                      onPress={() => {
                        onMove("box");
                        onClose();
                      }}
                    />
                  )}
                  {encounter.placement === "box" && (
                    <ActionButton
                      icon={{ ios: "person.badge.plus", android: "group_add" }}
                      label={
                        partyFull ? "Party full (6/6)" : "Add to Active Party"
                      }
                      disabled={partyFull}
                      accent={!partyFull}
                      onPress={() => {
                        onMove("party");
                        onClose();
                      }}
                    />
                  )}
                  {encounter.placement === "dead" ? (
                    <ActionButton
                      icon={{ ios: "arrow.uturn.backward", android: "undo" }}
                      label="Revive to PC Box"
                      onPress={() => {
                        onMove("box");
                        onClose();
                      }}
                    />
                  ) : (
                    <ActionButton
                      icon={{ ios: "heart.slash", android: "heart_broken" }}
                      label="Mark Fallen (Graveyard)"
                      danger
                      onPress={() => setMarkingDead(true)}
                    />
                  )}

                  <View className="flex-row gap-2 pt-1">
                    <Pressable
                      onPress={() => {
                        onClose();
                        onEditRoute();
                      }}
                      style={{ flex: 1, flexBasis: 0 }}
                      className="h-10 items-center justify-center rounded-tile bg-sunken active:opacity-70"
                    >
                      <Text className="text-caption font-semibold text-ink">
                        Edit details
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setGame(game);
                        onClose();
                        router.push({
                          pathname: "/pokemon/[id]",
                          params: { id: species.id },
                        });
                      }}
                      style={{ flex: 1, flexBasis: 0 }}
                      className="h-10 items-center justify-center rounded-tile bg-sunken active:opacity-70"
                    >
                      <Text className="text-caption font-semibold text-ink">
                        Open in Pokédex
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          </ScrollView>
        </View>
      </ModalCardMotion>
    </KeyboardAvoidingView>
  );
}

function ActionButton({
  icon,
  label,
  accent = false,
  danger = false,
  disabled = false,
  onPress,
}: {
  icon: { ios: string; android: string };
  label: string;
  accent?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const tint = accent ? colors["on-accent"] : danger ? "#EF4444" : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`h-11 flex-row items-center justify-center gap-2 rounded-tile active:opacity-75 ${
        accent ? "bg-accent" : danger ? "bg-red-500/10" : "bg-sunken"
      }`}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <SymbolView
        name={
          {
            ios: icon.ios,
            android: icon.android,
            web: icon.android,
          } as never
        }
        tintColor={tint}
        size={17}
      />
      <Text
        className={`text-callout font-semibold ${
          accent
            ? "text-on-accent"
            : danger
              ? "text-red-600 dark:text-red-400"
              : "text-ink"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
