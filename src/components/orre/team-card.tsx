import { SymbolView } from "expo-symbols";
import { Link } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { ExpandReveal } from "@/components/motion";
import { MoveChip } from "@/components/move-chip";
import { ItemLink } from "@/components/reference/item-link";
import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  Label,
  Segmented,
  TABULAR,
} from "@/components/ui";
import type { OrreTeam, OrreTeamMon } from "@/db/orre-queries";
import { useColors } from "@/theme/theme";

/**
 * One battle in Colosseum or XD: who, where, and the team as a row of
 * sprites. Tap for each Pokémon's item and moves. A battle with several
 * teams, such as before and after a snag, gets a switch between them.
 */
export function TeamCard({
  teams,
  detail,
}: {
  teams: readonly OrreTeam[];
  /** Under the name: the place, or the battle's number at Mt. Battle. */
  detail: string;
}) {
  const colors = useColors();
  const [variant, setVariant] = useState(0);
  const [open, setOpen] = useState(false);
  const shown = teams[variant] ?? teams[0];
  if (!shown) return null;

  return (
    <Card className="overflow-hidden">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        role="button"
        aria-expanded={open}
        className="gap-3 p-4 active:opacity-70"
      >
        <View className="flex-row items-center gap-3">
          <View className="flex-1">
            <Text className="text-body font-bold text-ink" numberOfLines={1}>
              {shown.trainerClass} {shown.trainerName}
            </Text>
            <Text className="text-callout text-ink-muted">{detail}</Text>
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
        </View>
        {!open && (
          <View className="flex-row">
            {shown.team.map((m) => (
              <View key={m.slot} className="w-[16.6%] items-center">
                <Sprite id={m.pokemonId} size={48} game="emerald" />
                <Text
                  className="text-micro font-medium text-ink-muted"
                  style={TABULAR}
                >
                  Lv {m.level}
                </Text>
                {m.shadow && (
                  <Text className="text-micro font-bold text-accent">
                    Shadow
                  </Text>
                )}
              </View>
            ))}
          </View>
        )}
      </Pressable>

      {teams.length > 1 && (
        <View className="px-4 pb-4">
          <Segmented
            options={teams.map((t, i) => ({
              value: i,
              label: t.variant ?? `Team ${i + 1}`,
            }))}
            value={variant}
            onChange={setVariant}
            fill
            small
          />
        </View>
      )}

      {open && (
        <ExpandReveal>
          {shown.note && (
            <Text className="px-4 pb-3 text-callout text-ink-muted">
              {shown.note}
            </Text>
          )}
          {shown.team.map((m) => (
            <View key={m.slot}>
              <Divider className="mx-4" />
              <Member mon={m} />
            </View>
          ))}
        </ExpandReveal>
      )}
    </Card>
  );
}

/** A team member in full. A Shadow Pokémon has both sets of moves. */
function Member({ mon }: { mon: OrreTeamMon }) {
  return (
    <View className="gap-2.5 p-4">
      <View className="flex-row items-center gap-3">
        <Link
          href={{ pathname: "/pokemon/[id]", params: { id: mon.pokemonId } }}
          aria-label={`${mon.name} in the Pokédex`}
          asChild
        >
          <Pressable className="active:opacity-60" hitSlop={4}>
            <Sprite id={mon.pokemonId} size={56} game="emerald" />
          </Pressable>
        </Link>
        <View className="flex-1 gap-0.5">
          <View className="flex-row items-center gap-2">
            <Text
              className="shrink text-body font-bold text-ink"
              numberOfLines={1}
            >
              {mon.name}
            </Text>
            <Text
              className="text-callout font-medium text-ink-muted"
              style={TABULAR}
            >
              Lv {mon.level}
            </Text>
            <View className="ml-auto flex-row gap-1">
              <TypeDot type={mon.type1} size={20} />
              {mon.type2 && <TypeDot type={mon.type2} size={20} />}
            </View>
          </View>
          {mon.item && (
            <Text className="text-caption text-ink-muted">
              Holds <ItemLink id={mon.itemId} name={mon.item} />
            </Text>
          )}
        </View>
      </View>

      {mon.shadow && (
        <>
          <Link
            href={{ pathname: "/orre/[id]", params: { id: mon.shadow.id } }}
            asChild
          >
            <Pressable className="flex-row items-center gap-2 rounded-tile bg-accent/10 px-3 py-2.5 active:opacity-60">
              <Text className="text-callout font-bold text-accent">
                Shadow Pokémon
              </Text>
              <Text
                className="flex-1 text-caption text-ink-muted"
                style={TABULAR}
              >
                {mon.shadow.level === mon.level
                  ? "How to snag it"
                  : `Lv ${mon.shadow.level} once snagged`}
              </Text>
              <Chevron />
            </Pressable>
          </Link>
          <Moves moves={mon.shadow.moves.map((name) => ({ name }))} />
          <Label>Once purified</Label>
        </>
      )}
      <Moves moves={mon.moves} />
    </View>
  );
}

function Moves({
  moves,
}: {
  moves: readonly (
    | OrreTeamMon["moves"][number]
    | { id?: undefined; name: string; type?: undefined }
  )[];
}) {
  return (
    <View className="flex-row flex-wrap justify-between gap-y-1.5">
      {moves.map((m) => (
        <MoveChip key={m.name} id={m.id} name={m.name} type={m.type} wide />
      ))}
    </View>
  );
}
