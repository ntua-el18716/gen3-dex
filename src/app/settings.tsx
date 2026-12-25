import { Stack } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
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

import { GamePickerSetting } from "@/components/game-picker-setting";
import { ModalCardMotion } from "@/components/motion";
import { GameCubeSetting } from "@/components/orre/gamecube-setting";
import {
  Card,
  Divider,
  MONO,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import {
  parseAppBackup,
  serializeAppBackup,
  type AppBackupData,
} from "@/lib/app-backup";
import {
  copyBackupText,
  exportBackupFile,
  pickBackupFile,
} from "@/lib/backup-io";
import { confirmAction } from "@/lib/confirm";
import { livingDexSets } from "@/lib/dex-tracker";
import { frontierSymbolSummary } from "@/lib/frontier-symbols";
import { totalOakChecked } from "@/lib/oak-state";
import { totalShadowsCaught } from "@/lib/shadow-tracker";
import { useAppSettings } from "@/state/app-settings";
import { useBreedingGoals } from "@/state/breeding-goals";
import { useDexTracker } from "@/state/dex-tracker";
import { useFrontierSymbols } from "@/state/frontier-symbols";
import { useListLayout, type ListLayout } from "@/state/list-layout";
import { useNuzlocke } from "@/state/nuzlocke";
import { useOakChallenge } from "@/state/oak-challenge";
import { usePurifyChamber } from "@/state/purify-chamber";
import { useShadowTracker } from "@/state/shadow-tracker";
import { useTeams } from "@/state/teams";
import {
  useColors,
  useThemePreference,
  type ThemePreference,
} from "@/theme/theme";

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: "system", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

const LAYOUT_OPTIONS: { value: ListLayout; label: string }[] = [
  { value: "sprite-right", label: "Sprites right" },
  { value: "sprite-left", label: "Sprites left" },
];

/** App-wide preferences: theme, Pokédex row layout, Nuzlocke tab, and Backup & Restore. */
export default function SettingsScreen() {
  const colors = useColors();
  const { preference, setPreference } = useThemePreference();
  const { layout, setLayout } = useListLayout();
  const {
    showNuzlockeTab,
    setShowNuzlockeTab,
    showBreedingTab,
    setShowBreedingTab,
    showOakTab,
    setShowOakTab,
  } = useAppSettings();

  const { teams, replaceTeams } = useTeams();
  const {
    state: dexState,
    livingCaught,
    replaceState: replaceDexState,
  } = useDexTracker();
  const {
    state: nuzlockeState,
    runs,
    replaceState: replaceNuzlockeState,
  } = useNuzlocke();
  const { symbols, replaceSymbols } = useFrontierSymbols();
  const {
    goals: breedingGoals,
    replaceGoals: replaceBreedingGoals,
    breeders: savedBreeders,
    replaceBreeders: replaceSavedBreeders,
  } = useBreedingGoals();
  const { state: oakState, replaceState: replaceOakState } = useOakChallenge();
  const { state: shadowState, replaceState: replaceShadowState } =
    useShadowTracker();
  const { sets: chamberSets, replaceSets: replaceChamberSets } =
    usePurifyChamber();

  const [exportOpen, setExportOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreKey, setRestoreKey] = useState(0);
  const [copied, setCopied] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const symbolSummary = useMemo(
    () => frontierSymbolSummary(symbols),
    [symbols],
  );
  const oakChecked = useMemo(() => totalOakChecked(oakState), [oakState]);
  const shadowsCaught = totalShadowsCaught(shadowState);

  const backupJson = useMemo(() => {
    if (!exportOpen) return "";
    return serializeAppBackup({
      teams,
      dexTracker: dexState,
      nuzlocke: nuzlockeState,
      frontierSymbols: symbols,
      breedingGoals,
      savedBreeders,
      oakChallenge: oakState,
      shadowTracker: shadowState,
      purifyChamber: chamberSets,
    });
  }, [
    exportOpen,
    teams,
    dexState,
    nuzlockeState,
    symbols,
    breedingGoals,
    savedBreeders,
    oakState,
    shadowState,
    chamberSets,
  ]);

  const handleCopyBackup = async () => {
    const ok = await copyBackupText(backupJson);
    if (ok) {
      setCopied(true);
      setExportNote("Copied backup text to clipboard.");
    } else {
      setExportNote("Could not copy automatically — select the text above.");
    }
  };

  const handleSaveJsonFile = async () => {
    const outcome = await exportBackupFile(backupJson);
    if (outcome === "downloaded") {
      setExportNote("Downloaded backup file.");
    } else if (outcome === "shared" || outcome === "text") {
      setExportNote("Backup ready to save or share.");
    }
  };

  const handleRestore = (data: AppBackupData) => {
    confirmAction({
      title: "Restore backup?",
      message:
        "This replaces your current teams, Pokédex tracker, Nuzlocke runs, Frontier symbols, Breeding data, Oak Challenge progress, Shadow Pokémon, and Purify Chamber.",
      confirmLabel: "Restore",
      onConfirm: () => {
        replaceTeams(data.teams);
        replaceDexState(data.dexTracker);
        replaceNuzlockeState(data.nuzlocke);
        replaceSymbols(data.frontierSymbols);
        if (data.breedingGoals) replaceBreedingGoals(data.breedingGoals);
        if (data.savedBreeders) replaceSavedBreeders(data.savedBreeders);
        if (data.oakChallenge) replaceOakState(data.oakChallenge);
        if (data.shadowTracker) replaceShadowState(data.shadowTracker);
        if (data.purifyChamber) replaceChamberSets(data.purifyChamber);
        setRestoreOpen(false);
        setStatusMessage("Backup restored successfully.");
      },
    });
  };

  return (
    <ScrollView contentContainerClassName="gap-6 px-4 pb-12 pt-3">
      <Stack.Screen options={{ title: "Settings" }} />

      <View className="gap-2">
        <SectionTitle>Appearance</SectionTitle>
        <Card className="gap-3 p-4">
          <View className="gap-1">
            <Text className="text-body font-semibold text-ink">Theme</Text>
            <Text className="text-caption text-ink-subtle">
              Match your device or lock light/dark mode.
            </Text>
          </View>
          <Segmented
            options={THEME_OPTIONS}
            value={preference}
            onChange={setPreference}
            fill
          />
        </Card>
        <GamePickerSetting />
      </View>

      <View className="gap-2">
        <SectionTitle>Pokédex</SectionTitle>
        <Card className="gap-3 p-4">
          <View className="gap-1">
            <Text className="text-body font-semibold text-ink">
              List sprite side
            </Text>
            <Text className="text-caption text-ink-subtle">
              Choose which side sprites appear on in the Pokédex list.
            </Text>
          </View>
          <Segmented
            options={LAYOUT_OPTIONS}
            value={layout}
            onChange={setLayout}
            fill
          />
        </Card>
      </View>

      <View className="gap-2">
        <SectionTitle>Optional Tabs</SectionTitle>
        <Card className="p-4">
          <View className="flex-row items-center justify-between gap-4">
            <View className="flex-1 flex-row items-center gap-3">
              <View className="h-9 w-9 items-center justify-center rounded-tile bg-sunken">
                <SymbolView
                  name={{
                    ios: "shield.fill",
                    android: "shield",
                    web: "shield",
                  }}
                  tintColor={colors.accent}
                  size={18}
                />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-body font-semibold text-ink">
                  Nuzlocke tab
                </Text>
                <Text className="text-caption text-ink-subtle">
                  Route encounters, Region Map, Dupes Clause, level caps &amp;
                  Hall of Fame. Saved runs stay safe if hidden.
                </Text>
              </View>
            </View>
            <Switch
              value={showNuzlockeTab}
              onValueChange={setShowNuzlockeTab}
              trackColor={{ false: colors.sunken, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>
          <Divider className="my-3.5" />
          <View className="flex-row items-center justify-between gap-4">
            <View className="flex-1 flex-row items-center gap-3">
              <View className="h-9 w-9 items-center justify-center rounded-tile bg-sunken">
                <SymbolView
                  name={{
                    ios: "heart.circle.fill",
                    android: "egg",
                    web: "egg",
                  }}
                  tintColor={colors.accent}
                  size={18}
                />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-body font-semibold text-ink">
                  Breeding tab
                </Text>
                <Text className="text-caption text-ink-subtle">
                  Breeding goals, 31-IV Box, Gen 3 IV odds &amp; Day Care rules.
                  Progress stays safe if hidden.
                </Text>
              </View>
            </View>
            <Switch
              value={showBreedingTab}
              onValueChange={setShowBreedingTab}
              trackColor={{ false: colors.sunken, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>
          <Divider className="my-3.5" />
          <View className="flex-row items-center justify-between gap-4">
            <View className="flex-1 flex-row items-center gap-3">
              <View className="h-9 w-9 items-center justify-center rounded-tile bg-sunken">
                <SymbolView
                  name={{
                    ios: "leaf.fill",
                    android: "park",
                    web: "park",
                  }}
                  tintColor={colors.accent}
                  size={18}
                />
              </View>
              <View className="flex-1 gap-0.5">
                <Text className="text-body font-semibold text-ink">
                  Oak Challenge tab
                </Text>
                <Text className="text-caption text-ink-subtle">
                  Badge-by-badge Professor Oak Challenge checklists, routes,
                  evolutions &amp; missables. Progress stays safe if hidden.
                </Text>
              </View>
            </View>
            <Switch
              value={showOakTab}
              onValueChange={setShowOakTab}
              trackColor={{ false: colors.sunken, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>
        </Card>
      </View>

      <GameCubeSetting />

      <View className="gap-2">
        <SectionTitle>Backup &amp; Restore</SectionTitle>
        <Card className="gap-3.5 p-4">
          <View className="gap-1">
            <Text className="text-body font-semibold text-ink">
              Saved progress
            </Text>
            <Text className="text-caption text-ink-subtle" style={TABULAR}>
              {teams.length} {teams.length === 1 ? "team" : "teams"} ·{" "}
              {livingCaught.size} caught · {runs.length}{" "}
              {runs.length === 1 ? "run" : "runs"} · {symbolSummary.earned}/
              {symbolSummary.total} symbols · {breedingGoals.length}{" "}
              {breedingGoals.length === 1 ? "goal" : "goals"} ·{" "}
              {savedBreeders.length}{" "}
              {savedBreeders.length === 1 ? "breeder" : "breeders"}
              {oakChecked > 0 ? ` · ${oakChecked} Oak` : ""}
              {shadowsCaught > 0 ? ` · ${shadowsCaught} Shadow` : ""}
            </Text>
          </View>

          {statusMessage && (
            <View className="flex-row items-center gap-2 rounded-tile bg-accent/15 px-3 py-2">
              <SymbolView
                name={{
                  ios: "checkmark.circle.fill",
                  android: "check_circle",
                  web: "check_circle",
                }}
                tintColor={colors.accent}
                size={16}
              />
              <Text className="text-caption font-semibold text-accent">
                {statusMessage}
              </Text>
            </View>
          )}

          <View className="flex-row gap-2.5">
            <Pressable
              onPress={() => {
                setStatusMessage(null);
                setCopied(false);
                setExportNote(null);
                setExportOpen(true);
              }}
              style={{ flex: 1, flexBasis: 0 }}
              className="flex-row items-center justify-center gap-2 rounded-tile bg-accent py-2.5 active:opacity-80"
            >
              <SymbolView
                name={{
                  ios: "square.and.arrow.up",
                  android: "ios_share",
                  web: "ios_share",
                }}
                tintColor={colors["on-accent"]}
                size={16}
              />
              <Text className="text-callout font-bold text-on-accent">
                Export data
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setStatusMessage(null);
                setRestoreKey((k) => k + 1);
                setRestoreOpen(true);
              }}
              style={{ flex: 1, flexBasis: 0 }}
              className="flex-row items-center justify-center gap-2 rounded-tile bg-sunken py-2.5 active:opacity-80"
            >
              <SymbolView
                name={{
                  ios: "square.and.arrow.down",
                  android: "download",
                  web: "download",
                }}
                tintColor={colors.ink}
                size={16}
              />
              <Text className="text-callout font-semibold text-ink">
                Restore
              </Text>
            </Pressable>
          </View>

          <Text className="text-caption text-ink-subtle">
            Saves all teams, caught/shiny Pokédex progress, Nuzlocke runs,
            Battle Frontier symbols, Breeding goals &amp; 31-IV Box, and Oak
            Challenge progress into one backup file.
          </Text>
        </Card>
      </View>

      {/* Export Modal */}
      <Modal
        visible={exportOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setExportOpen(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/50 px-5">
          <Pressable
            onPress={() => setExportOpen(false)}
            aria-label="Close export backup"
            className="absolute inset-0"
          />
          <ModalCardMotion style={{ width: "100%", maxWidth: 420 }}>
            <View className="w-full gap-3 rounded-card bg-surface p-4">
              <View className="flex-row items-center justify-between">
                <Text className="text-title font-bold text-ink">
                  Export Backup
                </Text>
                <Pressable
                  onPress={() => setExportOpen(false)}
                  hitSlop={8}
                  className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
                >
                  <SymbolView
                    name={{ ios: "xmark", android: "close", web: "close" }}
                    tintColor={colors.ink}
                    size={14}
                  />
                </Pressable>
              </View>
              <Text className="text-caption text-ink-subtle">
                Copy to clipboard or save as a backup file to transfer or keep
                your progress safe.
              </Text>
              <TextInput
                value={backupJson}
                editable={false}
                multiline
                selectTextOnFocus
                className="h-44 rounded-tile bg-sunken p-3 text-[11px] text-ink"
                style={[
                  MONO,
                  { includeFontPadding: false, textAlignVertical: "top" },
                ]}
              />
              {exportNote && (
                <Text className="text-caption font-semibold text-accent">
                  {exportNote}
                </Text>
              )}
              <View className="flex-row gap-2">
                <Pressable
                  onPress={handleCopyBackup}
                  style={{ flex: 1, flexBasis: 0 }}
                  className="flex-row items-center justify-center gap-1.5 rounded-tile bg-sunken py-2.5 active:opacity-75"
                >
                  <SymbolView
                    name={{
                      ios: copied ? "checkmark" : "doc.on.doc",
                      android: copied ? "check" : "content_copy",
                      web: copied ? "check" : "content_copy",
                    }}
                    tintColor={copied ? colors.accent : colors.ink}
                    size={15}
                  />
                  <Text
                    className={`text-callout font-semibold ${
                      copied ? "text-accent" : "text-ink"
                    }`}
                  >
                    {copied ? "Copied" : "Copy backup"}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={handleSaveJsonFile}
                  style={{ flex: 1, flexBasis: 0 }}
                  className="flex-row items-center justify-center gap-1.5 rounded-tile bg-accent py-2.5 active:opacity-80"
                >
                  <SymbolView
                    name={{
                      ios: "square.and.arrow.up",
                      android: "ios_share",
                      web: "download",
                    }}
                    tintColor={colors["on-accent"]}
                    size={15}
                  />
                  <Text className="text-callout font-bold text-on-accent">
                    Save file
                  </Text>
                </Pressable>
              </View>
            </View>
          </ModalCardMotion>
        </View>
      </Modal>

      {/* Restore Modal */}
      <Modal
        visible={restoreOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setRestoreOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          className="flex-1 items-center justify-center bg-black/50 px-5"
        >
          <Pressable
            onPress={() => setRestoreOpen(false)}
            aria-label="Close restore backup"
            className="absolute inset-0"
          />
          {restoreOpen && (
            <ModalCardMotion
              style={{ width: "100%", maxWidth: 420, maxHeight: "88%" }}
            >
              <RestoreBackupSheet
                key={restoreKey}
                onCancel={() => setRestoreOpen(false)}
                onRestore={handleRestore}
              />
            </ModalCardMotion>
          )}
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

function RestoreBackupSheet({
  onCancel,
  onRestore,
}: {
  onCancel: () => void;
  onRestore: (data: AppBackupData) => void;
}) {
  const colors = useColors();
  const [raw, setRaw] = useState("");
  const [pickedFile, setPickedFile] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const trimmed = raw.trim();
  const parsed = useMemo(
    () => (trimmed ? parseAppBackup(trimmed) : null),
    [trimmed],
  );
  const preview = useMemo(() => {
    if (!parsed) return null;
    const living = livingDexSets(parsed.dexTracker);
    const sym = frontierSymbolSummary(parsed.frontierSymbols);
    return {
      teams: parsed.teams.length,
      caught: living.caught.size,
      runs: parsed.nuzlocke.runs.length,
      symbols: sym.earned,
      totalSymbols: sym.total,
      goals: parsed.breedingGoals?.length ?? 0,
      breeders: parsed.savedBreeders?.length ?? 0,
      oak: parsed.oakChallenge ? totalOakChecked(parsed.oakChallenge) : 0,
    };
  }, [parsed]);

  const handlePickFile = async () => {
    setFileError(null);
    try {
      const picked = await pickBackupFile();
      if (!picked) return;
      setPickedFile(picked.name);
      setRaw(picked.text);
    } catch {
      setFileError("Could not read the selected file.");
    }
  };

  return (
    <View className="max-h-full w-full overflow-hidden rounded-card bg-surface">
      <ScrollView
        contentContainerClassName="gap-3 p-4"
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <View className="flex-row items-center justify-between">
          <Text className="text-title font-bold text-ink">Restore Backup</Text>
          <Pressable
            onPress={onCancel}
            hitSlop={8}
            className="h-8 w-8 items-center justify-center rounded-full bg-sunken active:opacity-70"
          >
            <SymbolView
              name={{ ios: "xmark", android: "close", web: "close" }}
              tintColor={colors.ink}
              size={14}
            />
          </Pressable>
        </View>
        <Text className="text-caption text-ink-subtle">
          Import a backup file or paste backup text below. Restoring replaces
          current teams, Pokédex tracker, Nuzlocke runs, Frontier symbols,
          Breeding data, and Oak Challenge progress.
        </Text>
        <Pressable
          onPress={handlePickFile}
          className="flex-row items-center justify-center gap-2 rounded-tile bg-sunken py-2.5 active:opacity-75"
        >
          <SymbolView
            name={{
              ios: "folder",
              android: "folder_open",
              web: "folder_open",
            }}
            tintColor={colors.ink}
            size={16}
          />
          <Text className="text-callout font-semibold text-ink">
            {pickedFile ? `Loaded: ${pickedFile}` : "Choose backup file"}
          </Text>
        </Pressable>
        {fileError && (
          <Text className="text-caption font-semibold text-red-600 dark:text-red-400">
            {fileError}
          </Text>
        )}
        <TextInput
          value={raw}
          onChangeText={(text) => {
            setPickedFile(null);
            setFileError(null);
            setRaw(text);
          }}
          placeholder="Or paste backup text here…"
          placeholderTextColor={colors["ink-subtle"]}
          multiline
          autoCapitalize="none"
          autoCorrect={false}
          className="h-36 rounded-tile bg-sunken p-3 text-[11px] text-ink"
          style={[
            MONO,
            { includeFontPadding: false, textAlignVertical: "top" },
          ]}
        />

        {trimmed.length > 0 && !parsed && (
          <Text className="text-caption font-semibold text-red-600 dark:text-red-400">
            Not a valid Gen 3 Companion backup.
          </Text>
        )}

        {preview && (
          <View className="rounded-tile bg-accent/15 px-3 py-2">
            <Text
              className="text-caption font-semibold text-accent"
              style={TABULAR}
            >
              Ready to restore: {preview.teams}{" "}
              {preview.teams === 1 ? "team" : "teams"} · {preview.caught} caught
              {" · "}
              {preview.runs} {preview.runs === 1 ? "run" : "runs"} ·{" "}
              {preview.symbols}/{preview.totalSymbols} symbols · {preview.goals}{" "}
              {preview.goals === 1 ? "goal" : "goals"} · {preview.breeders}{" "}
              {preview.breeders === 1 ? "breeder" : "breeders"}
              {preview.oak > 0 ? ` · ${preview.oak} Oak` : ""}
            </Text>
          </View>
        )}

        <View className="flex-row gap-2.5">
          <Pressable
            onPress={onCancel}
            style={{ flex: 1, flexBasis: 0 }}
            className="items-center justify-center rounded-tile bg-sunken py-2.5 active:opacity-70"
          >
            <Text className="text-callout font-semibold text-ink">Cancel</Text>
          </Pressable>
          <Pressable
            onPress={() => parsed && onRestore(parsed)}
            disabled={!parsed}
            style={{ flex: 1, flexBasis: 0, opacity: parsed ? 1 : 0.4 }}
            className="items-center justify-center rounded-tile bg-accent py-2.5 active:opacity-80"
          >
            <Text className="text-callout font-bold text-on-accent">
              Restore
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
