import { Link } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import {
  Card,
  Chevron,
  Divider,
  Pills,
  SearchField,
  Segmented,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import {
  getPyramidPickupItems,
  type PyramidPickupItem,
} from "@/db/frontier-queries";
import {
  PALACE_MOVE_GROUP_NOTES,
  PALACE_NATURES,
  PIKE_HINTS,
  PIKE_STATUS_ODDS,
  PYRAMID_ROUND_GUIDES,
  palaceDominantGroup,
  pyramidRoundGuide,
  type PikeRoomTone,
} from "@/lib/frontier-guides";
import { STAT_SHORT } from "@/lib/stat-labels";
import { useColors } from "@/theme/theme";

const TONE_BADGE: Record<PikeRoomTone, { bg: string; text: string }> = {
  safe: {
    bg: "bg-emerald-500/15",
    text: "text-emerald-700 dark:text-emerald-400",
  },
  heal: {
    bg: "bg-sky-500/15",
    text: "text-sky-700 dark:text-sky-400",
  },
  battle: {
    bg: "bg-amber-500/15",
    text: "text-amber-700 dark:text-amber-400",
  },
  hazard: {
    bg: "bg-red-500/15",
    text: "text-red-600 dark:text-red-400",
  },
};

/**
 * Collapsible Battle Pike attendant-hint translator (battle_pike.c &
 * BattleFrontier_BattlePikeThreePathRoom/scripts.inc).
 */
export function PikeHintsCard({ accent }: { accent: string }) {
  const colors = useColors();
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
      >
        <View
          className="h-9 w-9 items-center justify-center rounded-full"
          style={{ backgroundColor: `${accent}24` }}
        >
          <SymbolView
            name={{
              ios: "signpost.right.and.left.fill",
              android: "alt_route",
              web: "alt_route",
            }}
            tintColor={accent}
            size={20}
          />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-body font-semibold text-ink">
            Room hints guide
          </Text>
          <Text className="text-caption text-ink-muted">
            What each hallway attendant line means
          </Text>
        </View>
        <SymbolView
          name={{
            ios: open ? "chevron.up" : "chevron.down",
            android: open ? "expand_less" : "expand_more",
            web: open ? "expand_less" : "expand_more",
          }}
          tintColor={colors["ink-subtle"]}
          size={22}
        />
      </Pressable>

      {open && (
        <View className="gap-4 px-4 pb-4">
          <View className="rounded-tile bg-sunken p-3">
            <Text className="text-caption text-ink-muted">
              <Text className="font-semibold text-ink">Key rule: </Text>
              The other two doors can never be either room in the hinted door’s
              pair. While your party is at full HP, PP, and status, healing
              rooms are disabled.
            </Text>
          </View>

          <View className="gap-3">
            {PIKE_HINTS.map((hint, i) => (
              <View key={hint.key} className="gap-2">
                {i > 0 && <Divider />}
                <View className="gap-0.5 pt-0.5">
                  <Text className="text-body font-bold text-ink">
                    {hint.title}
                  </Text>
                  <Text className="text-caption italic text-ink-muted">
                    “{hint.quote}”
                  </Text>
                </View>
                <View className="gap-1.5">
                  {hint.rooms.map((r) => {
                    const badge = TONE_BADGE[r.tone];
                    return (
                      <View
                        key={r.room}
                        className="gap-1 rounded-tile bg-sunken px-3 py-2"
                      >
                        <View className="flex-row flex-wrap items-center gap-2">
                          <View
                            className={`rounded-md px-1.5 py-0.5 ${badge.bg}`}
                          >
                            <Text
                              className={`text-micro font-semibold ${badge.text}`}
                            >
                              {r.label}
                            </Text>
                          </View>
                          {r.disabledAtFullHealth && (
                            <Text className="text-micro text-ink-subtle">
                              Disabled at full health
                            </Text>
                          )}
                        </View>
                        <Text className="text-caption text-ink-muted">
                          {r.detail}
                        </Text>
                      </View>
                    );
                  })}
                </View>
                <Text className="text-caption text-ink-subtle">{hint.tip}</Text>
              </View>
            ))}
          </View>

          <Divider />
          <View className="gap-1.5">
            <Text className="text-caption font-semibold text-ink">
              Status room odds (Kirlia / Dusclops)
            </Text>
            {PIKE_STATUS_ODDS.map((o) => (
              <View
                key={o.status}
                className="flex-row items-center justify-between gap-2"
              >
                <View className="flex-1 gap-0.5">
                  <Text className="text-caption font-medium text-ink">
                    {o.status}
                  </Text>
                  <Text className="text-micro text-ink-subtle">
                    Immune: {o.immune}
                  </Text>
                </View>
                <Text
                  className="min-w-10 shrink-0 text-right text-caption font-semibold text-ink"
                  style={TABULAR}
                >
                  {o.rate}%
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

type PalaceFilter = "all" | "attack" | "defense" | "support";

const PALACE_COLORS = {
  attack: "#EF4444",
  defense: "#3B82F6",
  support: "#10B981",
} as const;

const SHIFT_LABEL = {
  attack: "Shifts to Attack",
  defense: "Shifts to Defense",
  support: "Shifts to Support",
  steady: "No shift",
} as const;

/**
 * Collapsible Battle Palace 25-nature move-preference table
 * (`gBattlePalaceNatureToMoveGroupLikelihood`).
 */
export function PalaceNatureGuideCard({ accent }: { accent: string }) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [hpBand, setHpBand] = useState<"normal" | "lowHp">("normal");
  const [filter, setFilter] = useState<PalaceFilter>("all");
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      PALACE_NATURES.filter((n) => {
        if (q && !n.name.toLowerCase().includes(q)) return false;
        if (filter === "all") return true;
        return palaceDominantGroup(n[hpBand]) === filter;
      }),
    [filter, hpBand, q],
  );

  return (
    <Card>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
      >
        <View
          className="h-9 w-9 items-center justify-center rounded-full"
          style={{ backgroundColor: `${accent}24` }}
        >
          <SymbolView
            name={{
              ios: "chart.bar.xaxis",
              android: "equalizer",
              web: "equalizer",
            }}
            tintColor={accent}
            size={20}
          />
        </View>
        <View className="flex-1 gap-0.5">
          <Text className="text-body font-semibold text-ink">
            Nature move preferences
          </Text>
          <Text className="text-caption text-ink-muted">
            Attack, Defense & Support odds for all 25 natures
          </Text>
        </View>
        <SymbolView
          name={{
            ios: open ? "chevron.up" : "chevron.down",
            android: open ? "expand_less" : "expand_more",
            web: open ? "expand_less" : "expand_more",
          }}
          tintColor={colors["ink-subtle"]}
          size={22}
        />
      </Pressable>

      {open && (
        <View className="gap-3.5 px-4 pb-4">
          <Segmented
            options={[
              { value: "normal", label: "Above 50% HP" },
              { value: "lowHp", label: "50% HP or less" },
            ]}
            value={hpBand}
            onChange={setHpBand}
            fill
          />

          <Pills
            options={[
              { value: "all", label: "All 25" },
              { value: "attack", label: "Attack-first" },
              { value: "defense", label: "Defense-first" },
              { value: "support", label: "Support-first" },
            ]}
            value={filter}
            onChange={setFilter}
            surface="card"
          />

          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Filter nature…"
            clearable
          />

          <View className="flex-row flex-wrap items-center gap-4 px-0.5">
            {(
              [
                ["attack", "Attack"],
                ["defense", "Defense"],
                ["support", "Support"],
              ] as const
            ).map(([k, label]) => (
              <View key={k} className="flex-row items-center gap-1.5">
                <View
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PALACE_COLORS[k] }}
                />
                <Text className="text-caption font-medium text-ink-muted">
                  {label}
                </Text>
              </View>
            ))}
          </View>

          <View className="gap-2">
            {shown.map((n) => {
              const odds = n[hpBand];
              const statMod =
                n.increasedStat && n.decreasedStat
                  ? `+${STAT_SHORT[n.increasedStat]} −${STAT_SHORT[n.decreasedStat]}`
                  : "Neutral";
              return (
                <View
                  key={n.id}
                  className="gap-1.5 rounded-tile bg-sunken px-3 py-2"
                >
                  <View className="flex-row items-baseline justify-between gap-2">
                    <View className="flex-row items-baseline gap-2">
                      <Text className="text-callout font-bold text-ink">
                        {n.name}
                      </Text>
                      <Text className="text-micro text-ink-subtle">
                        {statMod}
                      </Text>
                    </View>
                    {hpBand === "lowHp" && (
                      <Text className="text-micro text-ink-muted">
                        {SHIFT_LABEL[n.lowHpShift]}
                      </Text>
                    )}
                  </View>

                  <View className="h-2 flex-row overflow-hidden rounded-full">
                    <View
                      style={{
                        flex: odds.attack,
                        backgroundColor: PALACE_COLORS.attack,
                      }}
                    />
                    <View
                      style={{
                        flex: odds.defense,
                        backgroundColor: PALACE_COLORS.defense,
                      }}
                    />
                    <View
                      style={{
                        flex: odds.support,
                        backgroundColor: PALACE_COLORS.support,
                      }}
                    />
                  </View>

                  <View className="flex-row justify-between">
                    <Text
                      className="text-micro font-medium text-ink-muted"
                      style={TABULAR}
                    >
                      Atk {odds.attack}%
                    </Text>
                    <Text
                      className="text-micro font-medium text-ink-muted"
                      style={TABULAR}
                    >
                      Def {odds.defense}%
                    </Text>
                    <Text
                      className="text-micro font-medium text-ink-muted"
                      style={TABULAR}
                    >
                      Sup {odds.support}%
                    </Text>
                  </View>
                </View>
              );
            })}
            {shown.length === 0 && (
              <Text className="py-4 text-center text-callout text-ink-muted">
                No nature matches “{query}”.
              </Text>
            )}
          </View>

          <Divider />
          <View className="gap-1.5">
            <Text className="text-caption font-semibold text-ink">
              Move groups in the Battle Palace
            </Text>
            {PALACE_MOVE_GROUP_NOTES.map((g) => (
              <Text key={g.key} className="text-caption text-ink-muted">
                <Text className="font-semibold text-ink">{g.label}: </Text>
                {g.detail}
              </Text>
            ))}
          </View>
        </View>
      )}
    </Card>
  );
}

/**
 * Battle Pyramid live round theme + collapsible ground & Pickup item tables
 * (`battle_pyramid.c` & `BattleFrontier_BattlePyramidLobby/scripts.inc`).
 */
export function PyramidGuideSection({
  accent,
  floorsCleared,
  floor,
}: {
  accent: string;
  floorsCleared: number;
  floor: number;
}) {
  const db = useDb();
  const colors = useColors();
  const [showAllRounds, setShowAllRounds] = useState(false);
  const [pickupsOpen, setPickupsOpen] = useState(false);
  const [source, setSource] = useState<"floor" | "ability">("floor");

  const guide = pyramidRoundGuide(floorsCleared);
  const pickups = useMemo(
    () => getPyramidPickupItems(db, { floorsCleared, floor }),
    [db, floorsCleared, floor],
  );
  const drops: PyramidPickupItem[] =
    source === "floor" ? pickups.floorDrops : pickups.abilityDrops;
  const rarePreview = pickups.floorDrops
    .filter((d) => d.rate <= 4)
    .map((d) => d.name)
    .join(", ");

  return (
    <View className="gap-3">
      <Card className="gap-2.5 p-4">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-1 gap-0.5">
            <Text className="text-caption font-semibold text-ink-muted">
              Round {guide.round + 1} theme (cycles every 20 rounds)
            </Text>
            <Text className="text-headline font-bold text-ink">
              {guide.title}
            </Text>
          </View>
          <Tag>{`Round ${guide.round + 1}/20`}</Tag>
        </View>
        <Text className="text-callout text-ink-muted">{guide.summary}</Text>
        <Text className="text-caption text-ink-subtle">{guide.tip}</Text>

        <Pressable
          onPress={() => setShowAllRounds((v) => !v)}
          aria-expanded={showAllRounds}
          className="flex-row items-center justify-between pt-1 active:opacity-60"
        >
          <Text className="text-callout font-semibold text-accent">
            {showAllRounds ? "Hide all 20 round themes" : "All 20 round themes"}
          </Text>
          <SymbolView
            name={{
              ios: showAllRounds ? "chevron.up" : "chevron.down",
              android: showAllRounds ? "expand_less" : "expand_more",
              web: showAllRounds ? "expand_less" : "expand_more",
            }}
            tintColor={colors["ink-subtle"]}
            size={20}
          />
        </Pressable>

        {showAllRounds && (
          <View className="gap-1.5 pt-1">
            {PYRAMID_ROUND_GUIDES.map((r) => {
              const active = r.round === guide.round;
              return (
                <View
                  key={r.round}
                  className={`flex-row items-baseline gap-2.5 rounded-tile px-2.5 py-1.5 ${
                    active ? "bg-accent/15" : "bg-sunken"
                  }`}
                >
                  <Text
                    className={`w-7 text-caption font-bold ${
                      active ? "text-accent" : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                  >
                    R{r.round + 1}
                  </Text>
                  <View className="flex-1">
                    <Text className="text-caption font-semibold text-ink">
                      {r.title}
                    </Text>
                    <Text className="text-micro text-ink-muted">
                      {r.summary}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>

      <Card>
        <Pressable
          onPress={() => setPickupsOpen((o) => !o)}
          aria-expanded={pickupsOpen}
          className="min-h-14 flex-row items-center gap-3 px-4 py-3 active:bg-sunken"
        >
          <View
            className="h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: `${accent}24` }}
          >
            <SymbolView
              name={{
                ios: "bag.fill",
                android: "backpack",
                web: "backpack",
              }}
              tintColor={accent}
              size={20}
            />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-body font-semibold text-ink">
              Floor {floor} pickup items
            </Text>
            <Text className="text-caption text-ink-muted" numberOfLines={1}>
              {rarePreview
                ? `Rare: ${rarePreview}`
                : "Ground item balls & Pickup ability"}
            </Text>
          </View>
          <SymbolView
            name={{
              ios: pickupsOpen ? "chevron.up" : "chevron.down",
              android: pickupsOpen ? "expand_less" : "expand_more",
              web: pickupsOpen ? "expand_less" : "expand_more",
            }}
            tintColor={colors["ink-subtle"]}
            size={22}
          />
        </Pressable>

        {pickupsOpen && (
          <View className="gap-3 px-4 pb-4">
            <Segmented
              options={[
                { value: "floor", label: `Floor ${floor} ground` },
                { value: "ability", label: "Pickup ability" },
              ]}
              value={source}
              onChange={setSource}
              fill
            />

            <View>
              {drops.map((d, i) => {
                const row = (
                  <View className="min-h-11 flex-row items-center gap-3 py-1.5">
                    <ItemIcon id={d.itemId} size={28} />
                    <Text className="flex-1 text-callout font-medium text-ink">
                      {d.name}
                    </Text>
                    <Text
                      className="text-callout font-bold text-ink"
                      style={TABULAR}
                    >
                      {d.rate}%
                    </Text>
                    {d.itemId !== null && <Chevron />}
                  </View>
                );
                return (
                  <View key={d.key}>
                    {i > 0 && <Divider className="ml-10" />}
                    {d.itemId !== null ? (
                      <Link
                        href={{
                          pathname: "/item/[id]",
                          params: { id: d.itemId },
                        }}
                        asChild
                      >
                        <Pressable className="active:opacity-60">
                          {row}
                        </Pressable>
                      </Link>
                    ) : (
                      row
                    )}
                  </View>
                );
              })}
            </View>

            <Text className="text-caption text-ink-subtle">
              Level 50 and Open Level use the same Pyramid item tables. You
              start each fresh Battle Bag with 1 Hyper Potion and 1 Ether.
            </Text>
          </View>
        )}
      </Card>
    </View>
  );
}
