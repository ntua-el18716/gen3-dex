import { SymbolView } from "expo-symbols";
import { useColorScheme } from "nativewind";
import { useState } from "react";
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
import { Divider, Label } from "@/components/ui";
import { GAMES, type Game } from "@/db/schema";
import { confirmAction } from "@/lib/confirm";
import { GAME_INFO } from "@/lib/games";
import {
  DEFAULT_NUZLOCKE_RULES,
  deadMembers,
  partyMembers,
  type NuzlockeRules,
  type NuzlockeRun,
} from "@/lib/nuzlocke";
import { GAME_ACCENTS } from "@/theme/colors";
import { useColors } from "@/theme/theme";

function rgbString([r, g, b]: readonly [number, number, number]) {
  return `rgb(${r}, ${g}, ${b})`;
}

/** Modal to start a new Nuzlocke run or switch between saved runs. */
export function RunModal(props: {
  visible: boolean;
  initialTab?: "runs" | "new";
  defaultGame: Game;
  runs: NuzlockeRun[];
  activeRunId: string | null;
  onClose: () => void;
  onSelectRun: (id: string) => void;
  onCreateRun: (name: string, game: Game, rules: NuzlockeRules) => void;
  onDeleteRun: (id: string) => void;
}) {
  const { visible, onClose, initialTab = "runs", runs } = props;
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {visible && (
        <RunModalContent
          key={`${initialTab}:${runs.length === 0 ? "empty" : "list"}`}
          {...props}
          initialTab={initialTab}
        />
      )}
    </Modal>
  );
}

function RunModalContent({
  initialTab,
  defaultGame,
  runs,
  activeRunId,
  onClose,
  onSelectRun,
  onCreateRun,
  onDeleteRun,
}: {
  initialTab: "runs" | "new";
  defaultGame: Game;
  runs: NuzlockeRun[];
  activeRunId: string | null;
  onClose: () => void;
  onSelectRun: (id: string) => void;
  onCreateRun: (name: string, game: Game, rules: NuzlockeRules) => void;
  onDeleteRun: (id: string) => void;
}) {
  const colors = useColors();
  const scheme = useColorScheme().colorScheme === "dark" ? "dark" : "light";
  const [tab, setTab] = useState<"runs" | "new">(
    runs.length === 0 ? "new" : initialTab,
  );
  const [name, setName] = useState("");
  const [game, setGame] = useState<Game>(defaultGame);
  const [rules, setRules] = useState<NuzlockeRules>(DEFAULT_NUZLOCKE_RULES);

  const handleStart = () => {
    const label = name.trim() || `${GAME_INFO[game].name} Nuzlocke`;
    onCreateRun(label, game, rules);
    setName("");
    onClose();
  };

  const confirmDelete = (run: NuzlockeRun) => {
    confirmAction({
      title: "Delete Nuzlocke run?",
      message: `Remove "${run.name}" and all its recorded encounters?`,
      confirmLabel: "Delete",
      onConfirm: () => onDeleteRun(run.id),
    });
  };

  const showNewForm = tab === "new" || runs.length === 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      className="flex-1 items-center justify-center px-4 py-8"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.45)" }}
    >
      <Pressable
        onPress={onClose}
        aria-label="Close runs modal"
        className="absolute inset-0"
      />
      <ModalCardMotion
        style={{ width: "100%", maxWidth: 400, maxHeight: "85%" }}
      >
        <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
          <View className="flex-row items-center justify-between px-4 py-3.5">
            <Text className="text-headline font-bold text-ink">
              {showNewForm ? "New Nuzlocke Run" : "Your Runs"}
            </Text>
            <View className="flex-row items-center gap-2">
              {runs.length > 0 && (
                <Pressable
                  onPress={() => setTab(showNewForm ? "runs" : "new")}
                  hitSlop={6}
                  className="rounded-full bg-sunken px-3 py-1.5 active:opacity-70"
                >
                  <Text className="text-caption font-semibold text-ink">
                    {showNewForm ? "Saved runs" : "+ New"}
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

          {showNewForm ? (
            <ScrollView contentContainerClassName="gap-4 p-4">
              <View className="gap-1.5">
                <Label>Game version</Label>
                <View className="flex-row gap-1.5">
                  {GAMES.map((g) => {
                    const active = g === game;
                    const c = rgbString(GAME_ACCENTS[scheme][g]);
                    return (
                      <Pressable
                        key={g}
                        onPress={() => setGame(g)}
                        className="items-center justify-center rounded-tile py-2.5 active:opacity-75"
                        style={{
                          flex: 1,
                          flexBasis: 0,
                          backgroundColor: active ? c : colors.sunken,
                        }}
                      >
                        <Text
                          className="text-callout font-bold"
                          style={{
                            color: active ? colors["on-accent"] : colors.ink,
                          }}
                        >
                          {GAME_INFO[g].short}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text className="text-caption text-ink-subtle">
                  Pokémon {GAME_INFO[game].name}
                </Text>
              </View>

              <View className="gap-1.5">
                <Label>Run name</Label>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder={`${GAME_INFO[game].name} Nuzlocke`}
                  placeholderTextColor={colors["ink-subtle"]}
                  className="h-11 rounded-tile bg-sunken px-3 text-body text-ink"
                  style={{
                    paddingVertical: 0,
                    includeFontPadding: false,
                    textAlignVertical: "center",
                  }}
                />
              </View>

              <View className="gap-2.5">
                <Label>Ruleset</Label>
                <RuleToggle
                  title="Hardcore Level Caps"
                  note="Track exact Gym Leader & League ace level caps"
                  value={rules.hardcore}
                  onChange={(hardcore) => setRules((r) => ({ ...r, hardcore }))}
                />
                <RuleToggle
                  title="Dupes Clause"
                  note="Flag already-caught evolution lines on each route"
                  value={rules.dupesClause}
                  onChange={(dupesClause) =>
                    setRules((r) => ({ ...r, dupesClause }))
                  }
                />
                <RuleToggle
                  title="Shiny Clause"
                  note="Allow catching shinies even if their line is a dupe"
                  value={rules.shinyClause}
                  onChange={(shinyClause) =>
                    setRules((r) => ({ ...r, shinyClause }))
                  }
                />
              </View>

              <Pressable
                onPress={handleStart}
                className="h-12 items-center justify-center rounded-tile bg-accent active:opacity-80"
              >
                <Text className="text-body font-bold text-on-accent">
                  Start {GAME_INFO[game].name} Run
                </Text>
              </Pressable>
            </ScrollView>
          ) : (
            <ScrollView contentContainerClassName="pb-2">
              {runs.map((run, i) => {
                const active = run.id === activeRunId;
                const c = rgbString(GAME_ACCENTS[scheme][run.game]);
                const partyCount = partyMembers(run).length;
                const deadCount = deadMembers(run).length;
                return (
                  <View key={run.id}>
                    {i > 0 && <Divider className="ml-14" />}
                    <Pressable
                      onPress={() => {
                        onSelectRun(run.id);
                        onClose();
                      }}
                      className={`flex-row items-center gap-3 px-4 py-3 active:bg-sunken ${
                        active ? "bg-sunken/60" : ""
                      }`}
                    >
                      <View
                        className="h-9 w-9 items-center justify-center rounded-full"
                        style={{ backgroundColor: c }}
                      >
                        <Text
                          className="text-caption font-bold"
                          style={{ color: colors["on-accent"] }}
                        >
                          {GAME_INFO[run.game].short}
                        </Text>
                      </View>
                      <View className="flex-1 gap-0.5">
                        <View className="flex-row items-center gap-1.5">
                          <Text
                            className="shrink text-body font-semibold text-ink"
                            numberOfLines={1}
                          >
                            {run.name}
                          </Text>
                          {(run.hallOfFame || run.badges >= 10) && (
                            <View
                              className="flex-row items-center gap-0.5 rounded-full px-1.5 py-0.5"
                              style={{
                                backgroundColor: "rgba(226, 179, 60, 0.2)",
                              }}
                            >
                              <SymbolView
                                name={{
                                  ios: "crown.fill",
                                  android: "workspace_premium",
                                  web: "workspace_premium",
                                }}
                                tintColor={
                                  scheme === "dark" ? "#FCD34D" : "#B45309"
                                }
                                size={11}
                              />
                              <Text className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                HoF
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text className="text-caption text-ink-subtle">
                          {GAME_INFO[run.game].name} ·{" "}
                          {run.hallOfFame || run.badges >= 10
                            ? "Champion"
                            : `${Math.min(run.badges, 8)}/8 badges`}{" "}
                          · Party {partyCount} · RIP {deadCount}
                        </Text>
                      </View>
                      {active && (
                        <SymbolView
                          name={{
                            ios: "checkmark",
                            android: "check",
                            web: "check",
                          }}
                          tintColor={c}
                          size={18}
                        />
                      )}
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          confirmDelete(run);
                        }}
                        hitSlop={8}
                        aria-label={`Delete ${run.name}`}
                        className="h-8 w-8 items-center justify-center rounded-full active:bg-sunken"
                      >
                        <SymbolView
                          name={{
                            ios: "trash",
                            android: "delete",
                            web: "delete",
                          }}
                          tintColor={colors["ink-subtle"]}
                          size={16}
                        />
                      </Pressable>
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </ModalCardMotion>
    </KeyboardAvoidingView>
  );
}

function RuleToggle({
  title,
  note,
  value,
  onChange,
}: {
  title: string;
  note: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const colors = useColors();
  return (
    <View className="flex-row items-center justify-between gap-3 rounded-tile bg-sunken/70 px-3 py-2.5">
      <View className="flex-1">
        <Text className="text-callout font-semibold text-ink">{title}</Text>
        <Text className="text-caption text-ink-subtle">{note}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.line, true: colors.accent }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}
