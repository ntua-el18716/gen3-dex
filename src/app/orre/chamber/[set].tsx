import { router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useChamber, type SpeciesOption } from "@/components/orre/use-chamber";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import { Card, Divider, Label, Segmented, TABULAR } from "@/components/ui";
import { withEvolutions } from "@/db/shadow-queries";
import { useDb } from "@/db";
import { POKE_SPOT_SPECIES } from "@/lib/poke-spots";
import {
  emptyChamber,
  STEPS_PER_DROP,
  suggestRing,
  withSet,
  type Matchup,
} from "@/lib/purify-chamber";
import { shadowStatus } from "@/lib/shadow-tracker";
import { useShadowTracker } from "@/state/shadow-tracker";
import { useColors } from "@/theme/theme";

const BOARD = 320;
const PLACE = 88;
const MID = (BOARD - PLACE) / 2;
/** Top, right, bottom, left: clockwise. */
const PLACES = [
  { left: MID, top: 0 },
  { left: BOARD - PLACE, top: MID },
  { left: MID, top: BOARD - PLACE },
  { left: 0, top: MID },
];
/** The arrow from each place to the next. */
const ARROWS = [
  { left: 240, top: 48, rotate: "45deg" },
  { left: 240, top: 240, rotate: "135deg" },
  { left: 48, top: 240, rotate: "225deg" },
  { left: 48, top: 48, rotate: "315deg" },
];
const MATCHUP_TEXT: Record<Matchup, string> = {
  strong: "Super effective",
  neutral: "Neutral",
  weak: "Not very effective",
};

type Pool = "mine" | "xd" | "all";
const POOLS: { value: Pool; label: string }[] = [
  { value: "mine", label: "Purified" },
  { value: "xd", label: "In XD" },
  { value: "all", label: "All" },
];
const POOL_NOTES: Record<Pool, string> = {
  mine: "Uses the ones you’ve marked as purified, the Poké Spots and Duking’s trades, with their evolutions.",
  xd: "Uses everything Pokémon XD has, with evolutions.",
  all: "Uses all 386, for when you trade with the GBA games.",
};

/** One Set: the Shadow Pokémon, the four around it and how fast it works. */
export default function ChamberSetScreen() {
  const index = Number(useLocalSearchParams<{ set: string }>().set) - 1;
  const db = useDb();
  const chamber = useChamber();
  const { state: tracker } = useShadowTracker();
  const [pool, setPool] = useState<Pool>("xd");
  const [noRing, setNoRing] = useState(false);
  const set = chamber.sets[index];
  const info = chamber.described[index];
  if (!set || !info) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Purify Chamber" }} />
        <Text className="text-body text-ink-muted">There’s no such Set.</Text>
      </View>
    );
  }

  const pick = (slot: "shadow" | number) =>
    router.push({
      pathname: "/orre/chamber/pick",
      params: { set: index + 1, slot },
    });

  const suggest = () => {
    if (!info.shadow) return;
    // One Pokémon can't be in two Sets.
    const used = new Set(
      chamber.sets.flatMap((s, i) =>
        i === index ? [s.shadowId] : [s.shadowId, ...s.ring],
      ),
    );
    const allowed =
      pool === "all"
        ? null
        : pool === "xd"
          ? chamber.inXd
          : withEvolutions(db, [
              ...POKE_SPOT_SPECIES,
              ...chamber.shadows
                .map((s) => s.pokemonId)
                .filter((id) => shadowStatus(tracker, "xd", id) === "purified"),
            ]);
    const ring = suggestRing(
      info.shadow,
      chamber.species.filter(
        (p) => !used.has(p.id) && (!allowed || allowed.has(p.id)),
      ),
      chamber.match,
    );
    setNoRing(!ring);
    if (ring)
      chamber.replaceSets(
        withSet(chamber.sets, index, { ring: ring.map((p) => p.id) }),
      );
  };

  const facingName =
    info.facingSlot === null
      ? null
      : chamber.byId.get(set.ring[info.facingSlot]!)?.name;
  const isEmpty = !info.shadow && info.ring.length === 0;

  return (
    <ScrollView contentContainerClassName="gap-4 px-4 pb-12 pt-4">
      <Stack.Screen options={{ title: `Set ${index + 1}` }} />
      <View className="self-center" style={{ width: BOARD, height: BOARD }}>
        {PLACES.map((at, slot) => {
          const id = set.ring[slot] ?? null;
          return (
            <Place
              key={slot}
              at={at}
              label={`Place ${slot + 1}`}
              pokemon={id === null ? undefined : chamber.byId.get(id)}
              onPress={() => pick(slot)}
            />
          );
        })}
        {ARROWS.map((at, slot) => (
          <Arrow key={slot} at={at} matchup={info.matchups[slot] ?? null} />
        ))}
        <Place
          at={{ left: MID, top: MID }}
          label="Shadow Pokémon"
          pokemon={info.shadow}
          onPress={() => pick("shadow")}
          shadow
        />
      </View>

      <Card>
        <Row label="Heart Gauge">
          {info.drop > 0
            ? `−${info.drop} every ${STEPS_PER_DROP} steps`
            : "Doesn’t move yet"}
        </Row>
        <Divider className="mx-4" />
        <Row label="To purify">
          {info.steps === null
            ? "Choose a Shadow Pokémon and at least one other"
            : `About ${info.steps.toLocaleString("en-US")} steps from a full gauge`}
        </Row>
        {facingName && info.facing && (
          <>
            <Divider className="mx-4" />
            <Row label="Turn it to face">
              {`${facingName} (${MATCHUP_TEXT[info.facing].toLowerCase()})`}
            </Row>
          </>
        )}
      </Card>

      <Card className="gap-3 p-4">
        <Label>Suggest the four around it</Label>
        <Segmented
          options={POOLS}
          value={pool}
          onChange={(p) => {
            setPool(p);
            setNoRing(false);
          }}
          fill
          small
        />
        <Text className="text-caption text-ink-subtle">
          {POOL_NOTES[pool]} Leaves out Pokémon in your other Sets.
        </Text>
        <Pressable
          disabled={!info.shadow}
          onPress={suggest}
          className={`min-h-11 items-center justify-center rounded-tile ${
            info.shadow ? "bg-accent active:opacity-75" : "bg-sunken"
          }`}
        >
          <Text
            className={`text-body font-semibold ${
              info.shadow ? "text-on-accent" : "text-ink-subtle"
            }`}
          >
            {info.shadow ? "Find the fastest ring" : "Choose a Shadow Pokémon"}
          </Text>
        </Pressable>
        {noRing && (
          <Text className="text-caption text-ink-muted">
            There aren’t four different ones left to use.
          </Text>
        )}
      </Card>

      <Text className="px-1 text-caption text-ink-subtle">
        Rules from Bulbapedia. How Pokémon with two types count is worked out
        from Smogon’s example, so check the flow meter in the game.
      </Text>

      {!isEmpty && (
        <Pressable
          onPress={() =>
            chamber.replaceSets(
              withSet(chamber.sets, index, emptyChamber()[index]!),
            )
          }
          className="min-h-11 items-center justify-center active:opacity-60"
        >
          <Text className="text-body font-semibold text-ink-muted">
            Empty this Set
          </Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

function Place({
  at,
  label,
  pokemon,
  onPress,
  shadow = false,
}: {
  at: { left: number; top: number };
  label: string;
  pokemon: SpeciesOption | undefined;
  onPress: () => void;
  shadow?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      role="button"
      aria-label={`${label}: ${pokemon?.name ?? "empty"}`}
      className={`absolute items-center justify-center rounded-card active:opacity-60 ${
        shadow ? "bg-sunken" : "bg-surface"
      }`}
      style={{ ...at, width: PLACE, height: PLACE }}
    >
      {pokemon ? (
        <>
          <Sprite id={pokemon.id} size={52} game="emerald" />
          <Text
            className="px-1 text-micro font-semibold text-ink"
            numberOfLines={1}
          >
            {pokemon.name}
          </Text>
          <View className="absolute right-1.5 top-1.5 gap-0.5">
            <TypeDot type={pokemon.type1} size={14} />
            {pokemon.type2 && <TypeDot type={pokemon.type2} size={14} />}
          </View>
        </>
      ) : (
        <>
          <SymbolView
            name={{ ios: "plus", android: "add", web: "add" }}
            tintColor={colors["ink-subtle"]}
            size={20}
          />
          {shadow && (
            <Text className="text-micro font-semibold text-ink-subtle">
              Shadow
            </Text>
          )}
        </>
      )}
    </Pressable>
  );
}

/** Points clockwise; full colour when it's super effective. */
function Arrow({
  at,
  matchup,
}: {
  at: { left: number; top: number; rotate: string };
  matchup: Matchup | null;
}) {
  const colors = useColors();
  if (!matchup) return null;
  return (
    <View
      className="absolute items-center justify-center"
      style={{ left: at.left, top: at.top, width: 32, height: 32 }}
      aria-label={MATCHUP_TEXT[matchup]}
    >
      <View
        style={{ transform: [{ rotate: at.rotate }] }}
        className={matchup === "weak" ? "opacity-40" : ""}
      >
        <SymbolView
          name={{
            ios: "arrow.right",
            android: "arrow_forward",
            web: "arrow_forward",
          }}
          tintColor={
            matchup === "strong" ? colors.accent : colors["ink-subtle"]
          }
          size={matchup === "strong" ? 26 : 20}
        />
      </View>
    </View>
  );
}

function Row({ label, children }: { label: string; children: string }) {
  return (
    <View className="flex-row items-baseline gap-3 px-4 py-3">
      <Label className="w-28">{label}</Label>
      <Text className="flex-1 text-body text-ink" style={TABULAR}>
        {children}
      </Text>
    </View>
  );
}
