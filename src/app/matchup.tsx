import { LinearGradient } from "expo-linear-gradient";
import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { SideConditionsPanel } from "@/components/battle/side-conditions";
import { PokeballMark } from "@/components/pokeball-mark";
import { useTypeGradient } from "@/components/pokemon-row";
import { ItemLink } from "@/components/reference/item-link";
import { Sprite } from "@/components/sprite";
import { PurposeIcon } from "@/components/teams/purpose-icon";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Divider,
  Field,
  Label,
  Pills,
  SectionTitle,
  Segmented,
  TABULAR,
  Tag,
} from "@/components/ui";
import { useDb } from "@/db";
import {
  getBrainCombatant,
  getSetCombatant,
  getTeamCombatants,
  getTypeChart,
  type Combatant,
} from "@/db/damage-queries";
import {
  afterIntimidate,
  battleSpeed,
  calculateDamage,
  endOfTurnRecovery,
  FRESH_SIDE,
  summarize,
  weatherSuppressed,
  withConditions,
  type Battler,
  type DamageOptions,
  type SideConditions,
  type TypeMatchup,
  type Weather,
} from "@/lib/damage";
import {
  effectivenessLabel,
  koText,
  noDamageText,
  shareRange,
} from "@/lib/damage-labels";
import { FRONTIER_FACILITIES, FRONTIER_SYMBOLS } from "@/db/schema";
import { facilityInfo } from "@/lib/frontier-facilities";
import { useTeams } from "@/state/teams";

/**
 * A Battle Frontier set against one of your teams: for each of your
 * Pokémon, what its moves do to the opponent and what the opponent's do to
 * it, with the game's exact damage formula (lib/damage.ts).
 *
 * Opened from a set card with ?set=<id>&level=<n>&iv=<n>, or for a
 * Frontier Brain's Pokémon with ?brain=<facility>&symbol=<silver|gold>
 * &slot=<n>&level=<n> (their IVs are fixed).
 */
export default function MatchupScreen() {
  const params = useLocalSearchParams<{
    set: string;
    level: string;
    iv?: string;
    team?: string;
    brain?: string;
    symbol?: string;
    slot?: string;
  }>();
  const db = useDb();
  const { teams, startDraft } = useTeams();
  const level = Number(params.level) || 50;
  const setId = Number(params.set);
  const facility = FRONTIER_FACILITIES.find((f) => f === params.brain);
  const symbol = FRONTIER_SYMBOLS.find((s) => s === params.symbol);
  const slot = Number(params.slot);

  const chart = useMemo(() => getTypeChart(db), [db]);
  const found = useMemo(() => {
    if (facility && symbol) {
      const mon = getBrainCombatant(db, facility, symbol, slot, level);
      return mon && { foe: mon as Combatant, iv: mon.iv };
    }
    const iv = Number(params.iv) || 0;
    const mon = getSetCombatant(db, setId, level, iv);
    return mon && { foe: mon, iv };
  }, [db, facility, symbol, slot, setId, level, params.iv]);
  const foe = found?.foe ?? null;
  const iv = found?.iv ?? 0;
  const brainInfo = facility ? facilityInfo(facility) : undefined;
  const subtitle =
    facility && symbol
      ? `${brainInfo?.name ?? "Frontier Brain"}, ${symbol === "silver" ? "Silver" : "Gold"} team`
      : `Set ${setId}`;
  const usable = teams.filter((t) => t.members.length > 0);
  const [teamId, setTeamId] = useState(params.team ?? usable[0]?.id);
  const team = usable.find((t) => t.id === teamId) ?? usable[0];
  // (The React Compiler caches this; a manual useMemo can't track `team`.)
  const mine = team ? getTeamCombatants(db, team) : [];
  const [abilityKey, setAbilityKey] = useState<string | null>(null);
  const [weather, setWeather] = useState<Weather>("clear");
  const [doubles, setDoubles] = useState(false);
  const [critical, setCritical] = useState(false);
  const [theirSide, setTheirSide] = useState<SideConditions>(FRESH_SIDE);
  const [yourSide, setYourSide] = useState<SideConditions>(FRESH_SIDE);
  const [intimidate, setIntimidate] = useState(true);

  if (!foe) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Matchup" }} />
        <Text className="text-body text-ink-muted">No such set.</Text>
      </View>
    );
  }
  // Frontier Pokémon have either of their abilities; the user says which.
  const opponent: Combatant = {
    ...foe,
    battler: withConditions(
      { ...foe.battler, ability: abilityKey ?? foe.battler.ability },
      theirSide,
    ),
  };
  const options: DamageOptions = { weather, critical, doubles, frontier: true };
  const hasIntimidate =
    foe.abilities.some((a) => a.key === "ABILITY_INTIMIDATE") ||
    mine.some((m) => m?.battler.ability === "ABILITY_INTIMIDATE");

  return (
    <ScrollView contentContainerClassName="gap-6 px-4 pb-12 pt-2">
      <Stack.Screen options={{ title: "Matchup" }} />

      <FoeCard foe={opponent} subtitle={subtitle} iv={iv} />

      <Card className="gap-5 p-4">
        {foe.abilities.length > 1 && (
          <Field
            label={`${foe.name}'s ability`}
            note="Frontier Pokémon get either one at random."
          >
            <Segmented
              options={foe.abilities.map((a) => ({
                value: a.key,
                label: a.name,
              }))}
              value={opponent.battler.ability ?? ""}
              onChange={setAbilityKey}
              fill
            />
          </Field>
        )}
        <Field label="Weather">
          <Pills
            options={[
              { value: "clear" as const, label: "Clear" },
              { value: "sun" as const, label: "Sun" },
              { value: "rain" as const, label: "Rain" },
              { value: "sand" as const, label: "Sandstorm" },
              { value: "hail" as const, label: "Hail" },
            ]}
            value={weather}
            onChange={setWeather}
            surface="card"
          />
        </Field>
        <Field
          label="Battle format"
          note={
            doubles
              ? "Gen 3 Doubles: moves targeting both foes deal ½× (Earthquake stays full power) and screens reduce to ⅔×."
              : undefined
          }
        >
          <Segmented
            options={[
              { value: 0, label: "Singles" },
              { value: 1, label: "Doubles" },
            ]}
            value={doubles ? 1 : 0}
            onChange={(v) => {
              const next = v === 1;
              setDoubles(next);
              if (!next) {
                setTheirSide((s) =>
                  s.helpingHand ? { ...s, helpingHand: false } : s,
                );
                setYourSide((s) =>
                  s.helpingHand ? { ...s, helpingHand: false } : s,
                );
              }
            }}
            fill
          />
        </Field>
        <Field label="Hits">
          <Segmented
            options={[
              { value: 0, label: "Normal" },
              { value: 1, label: "Critical" },
            ]}
            value={critical ? 1 : 0}
            onChange={(v) => setCritical(v === 1)}
            fill
          />
        </Field>
        {hasIntimidate && (
          <Field
            label="Intimidate"
            note="Lowers the other side's Attack by one stage on entry."
          >
            <Segmented
              options={[
                { value: 1, label: "Apply" },
                { value: 0, label: "Ignore" },
              ]}
              value={intimidate ? 1 : 0}
              onChange={(v) => setIntimidate(v === 1)}
              fill
            />
          </Field>
        )}
      </Card>

      <Card>
        <SideConditionsPanel
          title={`Their ${foe.name}`}
          side={theirSide}
          onChange={setTheirSide}
          doubles={doubles}
        />
        <Divider className="ml-4" />
        <SideConditionsPanel
          title="Your Pokémon"
          side={yourSide}
          onChange={setYourSide}
          doubles={doubles}
        />
      </Card>

      {usable.length === 0 ? (
        <View className="items-center gap-3 px-4 py-6">
          <Text className="text-center text-body text-ink-muted">
            Save a team to see how each of your Pokémon fares against this set.
          </Text>
          <Pressable
            onPress={() => {
              startDraft(
                "emerald",
                facility && facility !== "factory" ? facility : "frontier",
              );
              router.push({
                pathname: "/teams/[id]",
                params: { id: "new" },
              });
            }}
            role="button"
            className="h-11 justify-center rounded-full bg-accent px-5 active:opacity-60"
          >
            <Text className="text-body font-semibold text-on-accent">
              Create a team
            </Text>
          </Pressable>
        </View>
      ) : (
        <View className="gap-3">
          <SectionTitle>Your team</SectionTitle>
          {usable.length > 1 && (
            <Pills
              options={usable.map((t) => ({
                value: t.id,
                label: t.name || "Untitled team",
                left: (
                  <PurposeIcon purpose={t.purpose} game={t.game} size={32} />
                ),
              }))}
              value={team?.id}
              onChange={setTeamId}
            />
          )}
          {team &&
            mine.map((member, slot) =>
              member ? (
                <MemberMatchup
                  key={slot}
                  teamId={team.id}
                  slot={slot}
                  member={member}
                  foe={opponent}
                  chart={chart}
                  options={options}
                  yourSide={yourSide}
                  theirSide={theirSide}
                  intimidate={intimidate}
                />
              ) : null,
            )}
          <Text className="px-1 text-caption text-ink-subtle">
            Percentages are of remaining HP. The game rolls 85–100% of the
            damage each hit, hence the ranges. KO counts factor in Leftovers,
            Sandstorm, Hail, Burn, and Poison end-of-turn HP changes; Quick Claw
            and other random procs aren’t counted.
          </Text>
        </View>
      )}
    </ScrollView>
  );
}

/** The opponent, tinted in its own colours. */
function FoeCard({
  foe,
  subtitle,
  iv,
}: {
  foe: Combatant;
  /** Where the opponent comes from: "Set 646", "Battle Tower, Gold team". */
  subtitle: string;
  iv: number;
}) {
  const { battler } = foe;
  const gradient = useTypeGradient({
    id: battler.pokemonId,
    type1: battler.type1,
    type2: battler.type2,
  });
  return (
    <View className="overflow-hidden rounded-card">
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0.6 }}
        style={{ position: "absolute", inset: 0 }}
      />
      <PokeballMark
        size={130}
        style={{ position: "absolute", left: -24, top: -24 }}
      />
      <View className="flex-row items-center gap-3 p-4">
        <Sprite id={battler.pokemonId} size={80} game="emerald" />
        <View className="flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Text className="flex-shrink text-title font-bold tracking-tight text-ink">
              {foe.name}
            </Text>
            <View className="ml-auto flex-row gap-1">
              <TypeDot type={battler.type1} size={22} />
              {battler.type2 && <TypeDot type={battler.type2} size={22} />}
            </View>
          </View>
          <Text className="text-callout text-ink-muted" style={TABULAR}>
            {subtitle} · Lv {battler.level} · every IV {iv}
          </Text>
          <Text className="text-callout text-ink-muted">
            {foe.itemName ? (
              <ItemLink id={foe.itemId} name={foe.itemName} />
            ) : (
              "No item"
            )}
            {"  "}
            <Text style={TABULAR}>
              {battler.currentHp !== undefined &&
              battler.currentHp < battler.stats.hp
                ? `${battler.currentHp} / ${battler.stats.hp} HP`
                : `${battler.stats.hp} HP`}
            </Text>
          </Text>
        </View>
      </View>
    </View>
  );
}

/** One of your Pokémon against the opponent, both ways. */
function MemberMatchup({
  teamId,
  slot,
  member,
  foe,
  chart,
  options,
  yourSide,
  theirSide,
  intimidate,
}: {
  teamId: string;
  slot: number;
  member: Combatant;
  foe: Combatant;
  chart: TypeMatchup[];
  options: DamageOptions;
  yourSide: SideConditions;
  theirSide: SideConditions;
  intimidate: boolean;
}) {
  // Each side's Intimidate hits the other on entry.
  let mine: Battler = withConditions(member.battler, yourSide);
  let theirs: Battler = foe.battler;
  const notes: string[] = [];
  if (intimidate) {
    const before = { mine, theirs };
    theirs = afterIntimidate(before.mine, before.theirs);
    mine = afterIntimidate(before.theirs, before.mine);
    if (theirs !== before.theirs)
      notes.push(`Intimidate: ${foe.name}’s Attack −1`);
    if (mine !== before.mine) notes.push(`${foe.name}’s Intimidate: Attack −1`);
  }
  const me = { ...member, battler: mine };
  const them = { ...foe, battler: theirs };
  const noWeather = weatherSuppressed(mine, theirs);
  const mySpeed = battleSpeed(mine, options.weather, noWeather);
  const theirSpeed = battleSpeed(theirs, options.weather, noWeather);
  return (
    <Card>
      <Link
        href={{
          pathname: "/teams/[id]/member/[slot]",
          params: { id: teamId, slot },
        }}
        asChild
      >
        <Pressable className="flex-row items-center gap-3 px-4 pb-2 pt-3 active:opacity-60">
          <Sprite id={member.battler.pokemonId} size={56} game="emerald" />
          <View className="flex-1 gap-0.5">
            <View className="flex-row items-center gap-2">
              <Text
                className="flex-shrink text-headline font-bold text-ink"
                numberOfLines={1}
              >
                {member.name}
              </Text>
              <Text
                className="text-caption font-medium text-ink-muted"
                style={TABULAR}
              >
                Lv {member.battler.level}
              </Text>
            </View>
            <Text className="text-callout text-ink-muted" style={TABULAR}>
              {mySpeed === theirSpeed
                ? "Speed tie"
                : mySpeed > theirSpeed
                  ? "Moves first"
                  : "Moves second"}
              {`  ·  ${mySpeed} vs ${theirSpeed} Speed`}
            </Text>
            {notes.map((n) => (
              <Text key={n} className="text-caption text-ink-subtle">
                {n}
              </Text>
            ))}
          </View>
        </Pressable>
      </Link>
      <MoveList
        title={`${member.name} attacks`}
        attacker={me}
        defender={them}
        chart={chart}
        options={{
          ...options,
          reflect: theirSide.reflect,
          lightScreen: theirSide.lightScreen,
          helpingHand: Boolean(options.doubles && yourSide.helpingHand),
        }}
        tone="good"
      />
      <Divider className="ml-4" />
      <MoveList
        title={`${foe.name} attacks`}
        attacker={them}
        defender={me}
        chart={chart}
        options={{
          ...options,
          reflect: yourSide.reflect,
          lightScreen: yourSide.lightScreen,
          helpingHand: Boolean(options.doubles && theirSide.helpingHand),
        }}
        tone="bad"
      />
    </Card>
  );
}

function MoveList({
  title,
  attacker,
  defender,
  chart,
  options,
  tone,
}: {
  title: string;
  attacker: Combatant;
  defender: Combatant;
  chart: TypeMatchup[];
  options: DamageOptions;
  /** Damage you deal is good news, damage you take is bad. */
  tone: "good" | "bad";
}) {
  const eot = endOfTurnRecovery(
    defender.battler,
    options.weather,
    weatherSuppressed(attacker.battler, defender.battler),
  );
  const eotNote =
    eot.effects.length > 0
      ? eot.effects
          .map(
            (e) => `${e.label} ${e.delta > 0 ? `+${e.delta}` : `−${-e.delta}`}`,
          )
          .join(" · ")
      : null;

  return (
    <View className="gap-3 px-4 py-3">
      <View className="gap-0.5">
        <Label>{title}</Label>
        {eotNote && (
          <Text className="text-micro text-ink-subtle" style={TABULAR}>
            End of turn on {defender.name}: {eotNote} HP
          </Text>
        )}
      </View>
      {attacker.moves.length === 0 && (
        <Text className="text-callout text-ink-subtle">No moves chosen.</Text>
      )}
      {attacker.moves.map((move) => {
        const result = calculateDamage(
          attacker.battler,
          defender.battler,
          move,
          chart,
          options,
        );
        const summary =
          result.kind === "damage"
            ? summarize(
                result,
                defender.battler.currentHp ?? defender.battler.stats.hp,
                { eotDelta: eot.net, maxHp: defender.battler.stats.hp },
              )
            : null;
        const effective =
          result.kind === "damage"
            ? effectivenessLabel(result.effectiveness)
            : null;
        return (
          <View key={move.id} className="gap-1.5">
            <View className="flex-row items-center gap-2">
              <Link
                href={{ pathname: "/move/[id]", params: { id: move.id } }}
                asChild
              >
                <Pressable className="flex-shrink flex-row items-center gap-2 active:opacity-60">
                  <TypeDot type={move.type} size={20} />
                  <Text
                    className="flex-shrink text-body font-semibold text-ink"
                    numberOfLines={1}
                  >
                    {move.name}
                  </Text>
                </Pressable>
              </Link>
              {effective && <Tag>{effective}</Tag>}
              <Text
                className={`ml-auto text-body font-bold ${
                  summary ? "text-ink" : "text-ink-subtle"
                }`}
                style={TABULAR}
              >
                {summary ? shareRange(summary) : "—"}
              </Text>
            </View>
            {summary && (
              <View className="h-1.5 overflow-hidden rounded-full bg-sunken">
                {/* Light up to the best roll, solid up to the worst. */}
                <View
                  className={`absolute bottom-0 left-0 top-0 rounded-full opacity-40 ${
                    tone === "good" ? "bg-accent" : "bg-red-500"
                  }`}
                  style={{ width: `${Math.min(1, summary.maxShare) * 100}%` }}
                />
                <View
                  className={`absolute bottom-0 left-0 top-0 rounded-full ${
                    tone === "good" ? "bg-accent" : "bg-red-500"
                  }`}
                  style={{ width: `${Math.min(1, summary.minShare) * 100}%` }}
                />
              </View>
            )}
            <Text className="text-caption text-ink-muted">
              {summary
                ? koText(summary, eot.net)
                : noDamageText(
                    result as Exclude<typeof result, { kind: "damage" }>,
                  )}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
