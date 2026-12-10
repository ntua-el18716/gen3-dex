import { SymbolView } from "expo-symbols";
import { Text, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { Sprite } from "@/components/sprite";
import { Card, Divider, SectionTitle, TABULAR, Tag } from "@/components/ui";
import type { Game } from "@/db/schema";
import { useColors } from "@/theme/theme";

const ITEM_POKE_BALL = 4;
const ITEM_EVERSTONE = 195;
const ITEM_SEA_INCENSE = 220;
const ITEM_LAX_INCENSE = 221;

const EGG_ODDS = [
  {
    pair: "Same species, different OT",
    msg: "Get along very well",
    odds: "70%",
  },
  {
    pair: "Same species, same OT",
    msg: "Seem to get along",
    odds: "50%",
  },
  {
    pair: "Different species, different OT",
    msg: "Seem to get along",
    odds: "50%",
  },
  {
    pair: "Different species, same OT",
    msg: "Don't seem to like each other",
    odds: "20%",
  },
  {
    pair: "Incompatible (or Undiscovered)",
    msg: "Prefer to play with others",
    odds: "0%",
  },
];

const EMERALD_IV_SLOTS = [
  {
    slot: "Pick 1",
    pool: "All 6 stats (HP, Atk, Def, SpA, SpD, Spe)",
    note: "Only chance to pass HP — never overwritten by Picks 2 or 3.",
  },
  {
    slot: "Pick 2",
    pool: "5 stats (excludes HP)",
    note: "Can overwrite Pick 1 if the same stat is chosen.",
  },
  {
    slot: "Pick 3",
    pool: "4 stats (excludes HP & Def)",
    note: "Can overwrite Pick 1 or Pick 2 — Atk, SpA, SpD, Spe pass most often.",
  },
];

/** Authoritative Gen 3 IV inheritance, Everstone, hatching, and egg move rules. */
export function BreedingRulesTab({ game }: { game: Game }) {
  const colors = useColors();
  const isEmerald = game === "emerald";

  return (
    <View className="gap-5 pb-6">
      {/* IV Inheritance */}
      <View className="gap-2">
        <SectionTitle>Gen 3 IV Inheritance</SectionTitle>
        <Card className="gap-3.5 p-4">
          <View className="flex-row flex-wrap gap-1.5">
            <Tag>Up to 3 inherited IVs</Tag>
            <Tag>No Power Items / Destiny Knot</Tag>
          </View>

          <Text className="text-callout text-ink">
            All 6 IVs start random (0–31), then up to{" "}
            <Text className="font-bold">3 IVs</Text> are copied from the parents
            (each pick has a 50/50 chance to come from Mother or Father).
          </Text>

          <Divider />

          {/* Emerald vs RS/FRLG split */}
          <View className="gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text className="text-body font-bold text-ink">
                Emerald&apos;s Shrinking-Pool Quirk
              </Text>
              {isEmerald && <Tag>Active game</Tag>}
            </View>
            <Text className="text-caption text-ink-muted">
              In Emerald, the 3 picks draw from progressively smaller stat pools
              and later picks can overwrite earlier ones — so eggs can inherit
              1, 2, or 3 distinct parent IVs:
            </Text>
            <View className="gap-2 pt-0.5">
              {EMERALD_IV_SLOTS.map((row) => (
                <View
                  key={row.slot}
                  className="gap-0.5 rounded-tile bg-sunken/70 px-3 py-2"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text className="text-caption font-bold text-accent">
                      {row.slot}
                    </Text>
                    <Text className="flex-1 text-right text-caption font-semibold text-ink">
                      {row.pool}
                    </Text>
                  </View>
                  <Text className="text-micro text-ink-muted">{row.note}</Text>
                </View>
              ))}
            </View>
          </View>

          <Divider />

          <View className="gap-1">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text className="text-body font-bold text-ink">
                Ruby, Sapphire, FireRed &amp; LeafGreen
              </Text>
              {!isEmerald && <Tag>Active game</Tag>}
            </View>
            <Text className="text-caption text-ink-muted">
              Picks 3 <Text className="font-semibold text-ink">distinct</Text>{" "}
              stats uniformly from all 6 stats without overwriting — every stat
              (including HP &amp; Defense) has an equal 50% chance to be
              inherited.
            </Text>
          </View>

          <View className="flex-row items-start gap-2 rounded-tile bg-accent/10 px-3 py-2.5">
            <SymbolView
              name={{
                ios: "lightbulb.fill",
                android: "lightbulb",
                web: "lightbulb",
              }}
              tintColor={colors.accent}
              size={16}
            />
            <Text className="flex-1 text-caption text-ink">
              <Text className="font-semibold">Tip:</Text> In Emerald, put your
              best HP &amp; Defense IVs on{" "}
              <Text className="font-semibold">both</Text> parents (or breed
              HP/Def parents first) since HP is only rolled on Pick 1 (16.7%
              chance).
            </Text>
          </View>
        </Card>
      </View>

      {/* Emerald-only Nature & Hatching */}
      <View className="gap-2">
        <SectionTitle>Nature &amp; Hatch Speed</SectionTitle>
        <Card className="gap-3.5 p-4">
          <View className="gap-2">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1 flex-row items-center gap-2">
                <View className="h-9 w-9 items-center justify-center rounded-tile bg-sunken">
                  <ItemIcon id={ITEM_EVERSTONE} size={26} />
                </View>
                <View className="flex-1">
                  <Text className="text-body font-bold text-ink">
                    Everstone Nature Passing
                  </Text>
                  <Text className="text-micro text-ink-subtle">
                    50% chance · Emerald only
                  </Text>
                </View>
              </View>
              <Sprite id={132} size={34} game={game} />
            </View>
            <Text className="text-caption text-ink-muted">
              Give an <Text className="font-semibold text-ink">Everstone</Text>{" "}
              to the <Text className="font-semibold text-ink">Mother</Text> for
              a <Text className="font-semibold text-ink">50%</Text> chance to
              pass her Nature. When breeding with{" "}
              <Text className="font-semibold text-ink">Ditto</Text>,{" "}
              <Text className="font-semibold text-ink">
                only Ditto&apos;s Everstone works
              </Text>{" "}
              (giving it to a female paired with Ditto has no effect). Does not
              work in R/S/FR/LG.
            </Text>
          </View>

          <Divider />

          <View className="gap-2">
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text className="text-body font-bold text-ink">
                  Flame Body / Magma Armor
                </Text>
                <Text className="text-micro text-ink-subtle">
                  Halves hatch steps · Emerald only
                </Text>
              </View>
              <View className="flex-row items-center gap-1">
                <Sprite id={218} size={32} game={game} />
                <Sprite id={323} size={32} game={game} />
              </View>
            </View>
            <Text className="text-caption text-ink-muted">
              Every egg cycle is{" "}
              <Text className="font-semibold text-ink">256 steps</Text>. In
              Emerald, keeping a Pokémon with{" "}
              <Text className="font-semibold text-ink">Flame Body</Text>{" "}
              (Slugma, Magcargo) or{" "}
              <Text className="font-semibold text-ink">Magma Armor</Text>{" "}
              (Slugma, Camerupt) in your party halves the steps needed to hatch.
            </Text>
          </View>
        </Card>
      </View>

      {/* Day Care Egg Generation Odds */}
      <View className="gap-2">
        <SectionTitle
          action={
            <Text className="text-caption text-ink-subtle">Per 256 steps</Text>
          }
        >
          Day Care Egg Odds
        </SectionTitle>
        <Card>
          {EGG_ODDS.map((row, i) => (
            <View key={row.pair}>
              {i > 0 && <Divider className="ml-4" />}
              <View className="flex-row items-center justify-between gap-3 px-4 py-2.5">
                <View className="flex-1 gap-0.5">
                  <Text className="text-callout font-semibold text-ink">
                    {row.pair}
                  </Text>
                  <Text className="text-caption text-ink-subtle">
                    “{row.msg}”
                  </Text>
                </View>
                <Text
                  className="text-body font-bold text-accent"
                  style={TABULAR}
                >
                  {row.odds}
                </Text>
              </View>
            </View>
          ))}
        </Card>
      </View>

      {/* Moves, Incense & Quirks */}
      <View className="gap-2">
        <SectionTitle>Moves, Species &amp; Incense</SectionTitle>
        <Card className="gap-3 p-4">
          <View className="flex-row items-start gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-tile bg-sunken">
              <Sprite id={235} size={34} game={game} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-callout font-bold text-ink">
                Moves come from the Father
              </Text>
              <Text className="text-caption text-ink-muted">
                Only the Father passes Egg Moves and TM/HM moves (Mothers cannot
                pass Egg Moves in Gen 3). Level-Up moves pass only if both
                parents know them.
              </Text>
            </View>
          </View>

          <Divider />

          <View className="gap-2">
            <Text className="text-callout font-bold text-ink">
              Baby Incense (Gen 3)
            </Text>
            <View className="gap-2">
              <View className="flex-row items-center gap-2.5 rounded-tile bg-sunken/70 px-3 py-2">
                <ItemIcon id={ITEM_SEA_INCENSE} size={24} />
                <View className="flex-1">
                  <Text className="text-caption font-semibold text-ink">
                    Sea Incense
                  </Text>
                  <Text className="text-micro text-ink-subtle">
                    Marill / Azumarill → Azurill
                  </Text>
                </View>
                <Sprite id={298} size={32} game={game} />
              </View>
              <View className="flex-row items-center gap-2.5 rounded-tile bg-sunken/70 px-3 py-2">
                <ItemIcon id={ITEM_LAX_INCENSE} size={24} />
                <View className="flex-1">
                  <Text className="text-caption font-semibold text-ink">
                    Lax Incense
                  </Text>
                  <Text className="text-micro text-ink-subtle">
                    Wobbuffet → Wynaut
                  </Text>
                </View>
                <Sprite id={360} size={32} game={game} />
              </View>
            </View>
          </View>

          <Divider />

          <View className="flex-row items-start gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-tile bg-sunken">
              <ItemIcon id={ITEM_POKE_BALL} size={26} />
            </View>
            <View className="flex-1 gap-0.5">
              <Text className="text-callout font-bold text-ink">
                Abilities &amp; Poké Balls
              </Text>
              <Text className="text-caption text-ink-muted">
                Hidden Abilities and Poké Ball inheritance do not exist in Gen
                3. Every hatched egg is in a standard Poké Ball, and
                dual-ability species roll 50/50.
              </Text>
            </View>
          </View>
        </Card>
      </View>
    </View>
  );
}
