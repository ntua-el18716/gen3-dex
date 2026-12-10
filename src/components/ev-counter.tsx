import { SymbolView } from "expo-symbols";
import { Pressable, Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { Sprite } from "@/components/sprite";
import { Card, Divider, Label, TABULAR, Tag } from "@/components/ui";
import type { Stat } from "@/db/schema";
import {
  canUseEvBerry,
  canUseVitamin,
  EV_BERRY_NAME,
  EV_TARGET_PRESETS,
  EV_VITAMIN_NAME,
  kosRemaining,
  remainingToTarget,
} from "@/lib/ev-counter";
import type { EvBonus } from "@/lib/ev-spots";
import { DISPLAY_STATS, STAT_NAME, STAT_SHORT } from "@/lib/stat-labels";
import type { StatSpread } from "@/lib/stats";
import { evTotal, MAX_EV, MAX_EV_TOTAL } from "@/lib/teams";
import { useColors } from "@/theme/theme";

export const ITEM_EXP_SHARE = 182;

export type EvSlot = "lead" | "share";

export type LinkedEvMember = {
  teamId: string;
  teamName: string;
  slot: number;
  pokemonId: number;
  pokemonName: string;
  savedEvs: StatSpread;
};

export type ExpShareConfig = {
  enabled: boolean;
  activeSlot: EvSlot;
  leadTotal: number;
  shareTotal: number;
  leadStatValue: number;
  leadStatTarget: number;
  shareStatValue: number;
  shareStatTarget: number;
  leadCanAdd: boolean;
  shareCanAdd: boolean;
  leadName?: string;
  shareName?: string;
  leadPokemonId?: number;
  sharePokemonId?: number;
  leadBonus: EvBonus;
  pokerus: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  onSelectSlot: (slot: EvSlot) => void;
  onTogglePokerus: (pokerus: boolean) => void;
};

function spreadsEqual(a: StatSpread, b: StatSpread): boolean {
  return DISPLAY_STATS.every((s) => a[s] === b[s]);
}

/**
 * Collapsible live EV training counter for Gen 3. Tracks all 6 stats up to
 * 255 each / 510 total, supports +1/+2/+3 base KO buttons (scaled by Macho
 * Brace / Pokérus), an optional second Exp. Share slot, Gen 3 vitamins (+10
 * up to 100), Emerald EV berries (−10), undo, and 1-tap sync with a saved
 * team member.
 */
export function EvCounterCard({
  stat,
  onSelectStat,
  bonus,
  evs,
  targets,
  canUndo,
  lastAction,
  linkedMember,
  hasTeamMembers,
  expanded,
  savedNotice,
  expShare,
  onToggleExpanded,
  onAddBaseYield,
  onVitamin,
  onBerry,
  onSetTarget,
  onUndo,
  onResetStat,
  onResetAll,
  onPickTeamMember,
  onUnlinkMember,
  onSaveToMember,
}: {
  stat: Stat;
  onSelectStat: (stat: Stat) => void;
  bonus: EvBonus;
  evs: StatSpread;
  targets: StatSpread;
  canUndo: boolean;
  lastAction: string | null;
  linkedMember: LinkedEvMember | null;
  hasTeamMembers: boolean;
  expanded: boolean;
  savedNotice: boolean;
  expShare: ExpShareConfig;
  onToggleExpanded: () => void;
  onAddBaseYield: (baseYield: 1 | 2 | 3) => void;
  onVitamin: () => void;
  onBerry: () => void;
  onSetTarget: (stat: Stat, value: number) => void;
  onUndo: () => void;
  onResetStat: () => void;
  onResetAll: () => void;
  onPickTeamMember: () => void;
  onUnlinkMember: () => void;
  onSaveToMember: () => void;
}) {
  const colors = useColors();
  const viewingShare = expShare.enabled && expShare.activeSlot === "share";
  const shareBonus: EvBonus = expShare.pokerus ? 2 : 1;
  const displayBonus: EvBonus = viewingShare ? shareBonus : bonus;

  const total = evTotal(evs);
  const current = evs[stat];
  const target = targets[stat];
  const remaining = remainingToTarget(evs, targets, stat);
  const totalLeft = MAX_EV_TOTAL - total;
  const canAddMore = expShare.enabled
    ? expShare.leadCanAdd || expShare.shareCanAdd
    : current < MAX_EV && total < MAX_EV_TOTAL;
  const vitaminReady = canUseVitamin(evs, stat);
  const berryReady = canUseEvBerry(evs, stat);
  const denom = target > 0 ? target : 252;
  const statFill = Math.min(1, current / denom);
  const isDirty = linkedMember
    ? !spreadsEqual(evs, linkedMember.savedEvs)
    : false;
  const slotLabel = viewingShare ? "Exp. Share" : "Lead";

  return (
    <Card>
      {/* Collapsible header */}
      <Pressable
        onPress={onToggleExpanded}
        aria-expanded={expanded}
        className="flex-row items-center justify-between gap-2 px-4 py-3 active:bg-sunken"
      >
        <View className="flex-1 flex-row items-center gap-2">
          {expShare.leadPokemonId ? (
            <Sprite id={expShare.leadPokemonId} size={28} />
          ) : null}
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Text className="text-body font-bold text-ink">
                Live EV counter
              </Text>
              <Tag>{`${expShare.leadTotal} / ${MAX_EV_TOTAL}`}</Tag>
            </View>
            {expShare.enabled ? (
              <View className="flex-row items-center gap-1.5">
                <Text
                  className="text-caption text-ink-muted"
                  style={TABULAR}
                  numberOfLines={1}
                >
                  {`${STAT_SHORT[stat]}: ${expShare.leadStatValue}${expShare.leadStatTarget > 0 ? `/${expShare.leadStatTarget}` : ""}`}
                </Text>
                <Text className="text-caption text-ink-subtle">·</Text>
                {expShare.sharePokemonId ? (
                  <Sprite id={expShare.sharePokemonId} size={18} />
                ) : (
                  <ItemIcon id={ITEM_EXP_SHARE} size={14} />
                )}
                <Text
                  className="text-caption text-ink-muted"
                  style={TABULAR}
                  numberOfLines={1}
                >
                  {`${expShare.shareStatValue}${expShare.shareStatTarget > 0 ? `/${expShare.shareStatTarget}` : ""}`}
                </Text>
              </View>
            ) : (
              <Text className="text-caption text-ink-muted" numberOfLines={1}>
                {linkedMember
                  ? `${linkedMember.pokemonName} · ${linkedMember.teamName}`
                  : `${STAT_NAME[stat]}: ${current}${target > 0 ? ` / ${target}` : ""}`}
              </Text>
            )}
          </View>
        </View>
        <SymbolView
          name={{
            ios: expanded ? "chevron.up" : "chevron.down",
            android: expanded ? "expand_less" : "expand_more",
            web: expanded ? "expand_less" : "expand_more",
          }}
          tintColor={colors["ink-subtle"]}
          size={18}
        />
      </Pressable>

      {expanded && (
        <View className="gap-3 px-4 pb-4">
          <Divider />

          {/* Lead / Exp. Share slot switcher when 2nd slot is active */}
          {expShare.enabled && (
            <View className="flex-row items-center gap-1.5">
              <Pressable
                onPress={() => expShare.onSelectSlot("lead")}
                style={{ flex: 1, flexBasis: 0 }}
                className={`flex-row items-center justify-center gap-1.5 rounded-tile px-2.5 py-2 active:opacity-70 ${
                  !viewingShare ? "bg-ink" : "bg-sunken"
                }`}
              >
                {expShare.leadPokemonId ? (
                  <Sprite id={expShare.leadPokemonId} size={20} />
                ) : null}
                <View className="min-w-0 shrink">
                  <Text
                    className={`text-caption font-semibold ${
                      !viewingShare ? "text-canvas" : "text-ink"
                    }`}
                    numberOfLines={1}
                  >
                    {expShare.leadName ?? "Lead"}
                  </Text>
                  <Text
                    className={`text-micro ${
                      !viewingShare ? "text-canvas/75" : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                  >
                    {expShare.leadTotal}/{MAX_EV_TOTAL} · {expShare.leadBonus}×
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => expShare.onSelectSlot("share")}
                style={{ flex: 1, flexBasis: 0 }}
                className={`flex-row items-center justify-center gap-1.5 rounded-tile px-2.5 py-2 active:opacity-70 ${
                  viewingShare ? "bg-ink" : "bg-sunken"
                }`}
              >
                {expShare.sharePokemonId ? (
                  <Sprite id={expShare.sharePokemonId} size={20} />
                ) : (
                  <ItemIcon id={ITEM_EXP_SHARE} size={18} />
                )}
                <View className="min-w-0 shrink">
                  <Text
                    className={`text-caption font-semibold ${
                      viewingShare ? "text-canvas" : "text-ink"
                    }`}
                    numberOfLines={1}
                  >
                    {expShare.shareName ?? "Exp. Share"}
                  </Text>
                  <Text
                    className={`text-micro ${
                      viewingShare ? "text-canvas/75" : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                  >
                    {expShare.shareTotal}/{MAX_EV_TOTAL} · {shareBonus}×
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={() => expShare.onToggleEnabled(false)}
                accessibilityLabel="Turn off Exp. Share slot"
                hitSlop={6}
                className="h-11 w-9 items-center justify-center rounded-tile bg-sunken active:opacity-60"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors["ink-subtle"]}
                  size={15}
                />
              </Pressable>
            </View>
          )}

          {/* Exp. Share multiplier toggle (no Macho Brace in Gen 3) */}
          {viewingShare && (
            <View className="flex-row items-center justify-between gap-2 rounded-tile bg-sunken px-3 py-2">
              <View className="flex-1">
                <Text className="text-caption font-semibold text-ink">
                  Exp. Share multiplier
                </Text>
                <Text className="text-micro text-ink-subtle">
                  Holds Exp. Share · no Macho Brace
                </Text>
              </View>
              <View className="flex-row gap-1">
                <Pressable
                  onPress={() => expShare.onTogglePokerus(false)}
                  className={`rounded-full px-2.5 py-1 active:opacity-70 ${
                    !expShare.pokerus ? "bg-ink" : "bg-surface"
                  }`}
                >
                  <Text
                    className={`text-micro font-semibold ${
                      !expShare.pokerus ? "text-canvas" : "text-ink-muted"
                    }`}
                  >
                    1× Base
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => expShare.onTogglePokerus(true)}
                  className={`rounded-full px-2.5 py-1 active:opacity-70 ${
                    expShare.pokerus ? "bg-accent" : "bg-surface"
                  }`}
                >
                  <Text
                    className={`text-micro font-semibold ${
                      expShare.pokerus ? "text-on-accent" : "text-ink-muted"
                    }`}
                  >
                    2× Pokérus
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Team sync row */}
          {linkedMember ? (
            <View className="flex-row items-center justify-between gap-2 rounded-tile bg-sunken px-3 py-2">
              <View className="flex-1 gap-0.5">
                <Text
                  className="text-caption font-semibold text-ink"
                  numberOfLines={1}
                >
                  Synced with {linkedMember.pokemonName}
                </Text>
                <Pressable onPress={onPickTeamMember} hitSlop={6}>
                  <Text className="text-micro font-semibold text-accent">
                    Switch Pokémon
                  </Text>
                </Pressable>
              </View>
              <Pressable
                onPress={onSaveToMember}
                disabled={!isDirty && !savedNotice}
                className={`h-8 flex-row items-center gap-1 rounded-full px-3 active:opacity-70 ${
                  isDirty ? "bg-accent" : "bg-surface"
                }`}
              >
                <Text
                  className={`text-caption font-semibold ${
                    isDirty ? "text-on-accent" : "text-ink-muted"
                  }`}
                >
                  {savedNotice ? "Saved" : isDirty ? "Save to team" : "Synced"}
                </Text>
              </Pressable>
              <Pressable
                onPress={onUnlinkMember}
                accessibilityLabel="Unlink team Pokémon"
                hitSlop={8}
                className="px-1 active:opacity-60"
              >
                <SymbolView
                  name={{ ios: "xmark", android: "close", web: "close" }}
                  tintColor={colors["ink-subtle"]}
                  size={15}
                />
              </Pressable>
            </View>
          ) : hasTeamMembers ? (
            <Pressable
              onPress={onPickTeamMember}
              className="flex-row items-center justify-between rounded-tile bg-sunken px-3 py-2 active:opacity-70"
            >
              <Text className="text-caption font-medium text-ink-muted">
                {expShare.enabled
                  ? `Link team Pokémon to ${slotLabel}`
                  : "Load EVs from a saved team Pokémon"}
              </Text>
              <Text className="text-caption font-semibold text-accent">
                Link
              </Text>
            </Pressable>
          ) : null}

          {/* Subtle opt-in for Exp. Share 2nd slot when off */}
          {!expShare.enabled && (
            <Pressable
              onPress={() => expShare.onToggleEnabled(true)}
              className="flex-row items-center justify-between rounded-tile bg-sunken px-3 py-2 active:opacity-70"
            >
              <View className="flex-row items-center gap-2">
                <ItemIcon id={ITEM_EXP_SHARE} size={18} />
                <Text className="text-caption font-medium text-ink-muted">
                  Track 2nd Pokémon with Exp. Share
                </Text>
              </View>
              <Text className="text-caption font-semibold text-accent">
                + Add
              </Text>
            </Pressable>
          )}

          {/* Active stat readout + target presets */}
          <View className="gap-2">
            <View className="flex-row items-baseline justify-between gap-2">
              <View className="flex-row items-baseline gap-1.5">
                <Text className="text-callout font-semibold text-ink-muted">
                  {STAT_NAME[stat]}
                </Text>
                <Text className="text-title font-bold text-ink" style={TABULAR}>
                  {current}
                </Text>
                <Text
                  className="text-callout font-medium text-ink-subtle"
                  style={TABULAR}
                >
                  / {target > 0 ? target : MAX_EV}
                </Text>
              </View>
              <View className="flex-row items-center gap-1">
                {EV_TARGET_PRESETS.map((preset) => {
                  const active = target === preset;
                  return (
                    <Pressable
                      key={preset}
                      onPress={() => onSetTarget(stat, preset)}
                      className={`rounded-full px-2 py-0.5 active:opacity-60 ${
                        active ? "bg-ink" : "bg-sunken"
                      }`}
                    >
                      <Text
                        className={`text-micro font-semibold ${
                          active ? "text-canvas" : "text-ink-muted"
                        }`}
                        style={TABULAR}
                      >
                        {preset === 0 ? "Off" : preset}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Stat progress bar */}
            <View className="h-2 overflow-hidden rounded-full bg-sunken">
              <View
                className="h-full rounded-full bg-accent"
                style={{ width: `${statFill * 100}%` }}
              />
            </View>

            {/* Remaining KOs / last action line */}
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-caption text-ink-muted" style={TABULAR}>
                {target > 0 && remaining === 0
                  ? `${STAT_SHORT[stat]} target reached`
                  : target > 0
                    ? `${remaining} left (${kosRemaining(remaining, 1, displayBonus)} KOs at +${displayBonus})`
                    : `${totalLeft} total EVs left`}
              </Text>
              {lastAction ? (
                <Text
                  className="shrink text-micro font-medium text-accent"
                  numberOfLines={1}
                >
                  {lastAction}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Quick KO yield buttons (+1 / +2 / +3 base, scaled by bonus) */}
          <View className="gap-1.5">
            <Label>
              {expShare.enabled
                ? `Add KO (Lead ${expShare.leadBonus}× · Exp. Share ${shareBonus}×)`
                : `Add KO (${displayBonus}× · or tap a Pokémon below)`}
            </Label>
            <View className="flex-row gap-2">
              {([1, 2, 3] as const).map((base) => {
                const gain = base * displayBonus;
                return (
                  <Pressable
                    key={base}
                    disabled={!canAddMore}
                    onPress={() => onAddBaseYield(base)}
                    className={`flex-1 items-center justify-center rounded-tile py-2.5 active:opacity-70 ${
                      canAddMore ? "bg-accent" : "bg-sunken opacity-50"
                    }`}
                  >
                    <Text
                      className={`text-headline font-bold ${
                        canAddMore ? "text-on-accent" : "text-ink-subtle"
                      }`}
                      style={TABULAR}
                    >
                      +{gain}
                    </Text>
                    <Text
                      className={`text-micro font-medium ${
                        canAddMore ? "text-on-accent/80" : "text-ink-subtle"
                      }`}
                      numberOfLines={1}
                    >
                      {base} EV yield
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Vitamin (+10 to 100) + Emerald EV berry (−10) */}
          <View className="flex-row gap-2">
            <Pressable
              disabled={!vitaminReady}
              onPress={onVitamin}
              className={`flex-1 flex-row items-center justify-between rounded-tile bg-sunken px-3 py-2 active:opacity-70 ${
                vitaminReady ? "" : "opacity-45"
              }`}
            >
              <View>
                <Text className="text-caption font-semibold text-ink">
                  {EV_VITAMIN_NAME[stat]}
                </Text>
                <Text className="text-micro text-ink-subtle">Max 100 EVs</Text>
              </View>
              <Text
                className="text-callout font-bold text-accent"
                style={TABULAR}
              >
                +10
              </Text>
            </Pressable>

            <Pressable
              disabled={!berryReady}
              onPress={onBerry}
              className={`flex-1 flex-row items-center justify-between rounded-tile bg-sunken px-3 py-2 active:opacity-70 ${
                berryReady ? "" : "opacity-45"
              }`}
            >
              <View>
                <Text className="text-caption font-semibold text-ink">
                  {EV_BERRY_NAME[stat]} Berry
                </Text>
                <Text className="text-micro text-ink-subtle">Emerald</Text>
              </View>
              <Text
                className="text-callout font-bold text-ink-muted"
                style={TABULAR}
              >
                −10
              </Text>
            </Pressable>
          </View>

          {/* Compact 6-stat switcher strip */}
          <View className="flex-row gap-1">
            {DISPLAY_STATS.map((s) => {
              const selected = s === stat;
              const val = evs[s];
              const hit = targets[s] > 0 && val >= targets[s];
              return (
                <Pressable
                  key={s}
                  onPress={() => onSelectStat(s)}
                  className={`flex-1 items-center rounded-lg py-1.5 active:opacity-70 ${
                    selected ? "bg-ink" : "bg-sunken"
                  }`}
                >
                  <Text
                    className={`text-micro font-medium ${
                      selected ? "text-canvas/80" : "text-ink-subtle"
                    }`}
                  >
                    {STAT_SHORT[s]}
                  </Text>
                  <Text
                    className={`text-caption font-bold ${
                      selected
                        ? "text-canvas"
                        : hit
                          ? "text-accent"
                          : "text-ink"
                    }`}
                    style={TABULAR}
                  >
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Footer actions */}
          <View className="flex-row items-center justify-between pt-0.5">
            <Pressable
              disabled={!canUndo}
              onPress={onUndo}
              hitSlop={6}
              className={canUndo ? "active:opacity-60" : "opacity-35"}
            >
              <Text className="text-caption font-semibold text-accent">
                Undo
              </Text>
            </Pressable>
            <View className="flex-row items-center gap-4">
              <Pressable
                disabled={current === 0}
                onPress={onResetStat}
                hitSlop={6}
                className={current > 0 ? "active:opacity-60" : "opacity-35"}
              >
                <Text className="text-caption font-semibold text-ink-muted">
                  Reset {STAT_SHORT[stat]}
                </Text>
              </Pressable>
              <Pressable
                disabled={total === 0}
                onPress={onResetAll}
                hitSlop={6}
                className={total > 0 ? "active:opacity-60" : "opacity-35"}
              >
                <Text className="text-caption font-semibold text-ink-muted">
                  Reset all
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </Card>
  );
}
