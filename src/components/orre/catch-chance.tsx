import { useState } from "react";
import { Text, View } from "react-native";

import {
  Card,
  Divider,
  Field,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import type { ShadowDetail } from "@/db/shadow-queries";
import type { CaptureStatus } from "@/lib/catch-rate";
import { alwaysCaught } from "@/lib/shadow";
import { chanceText, snagChances, type HpLeft } from "@/lib/shadow-catch";

const HP_OPTIONS: { value: HpLeft; label: string }[] = [
  { value: "full", label: "Full" },
  { value: "half", label: "Half" },
  { value: "quarter", label: "Quarter" },
  { value: "one", label: "1 HP" },
];
// Each stands for the statuses with the same bonus.
const STATUS_OPTIONS: { value: CaptureStatus; label: string }[] = [
  { value: "none", label: "None" },
  { value: "paralysis", label: "Par, Psn, Brn" },
  { value: "sleep", label: "Slp, Frz" },
];

/** The odds of snagging it with each ball, for its HP and status. */
export function CatchChance({ shadow }: { shadow: ShadowDetail }) {
  const [hp, setHp] = useState<HpLeft>("one");
  const [status, setStatus] = useState<CaptureStatus>("none");
  const { battleLevel } = shadow;
  if (battleLevel === null) return null; // a gift
  const chances = snagChances({ ...shadow, battleLevel }, hp, status);

  return (
    <View className="gap-2">
      <SectionTitle>Chance to snag it</SectionTitle>
      <Card className="gap-4 p-4">
        {alwaysCaught(shadow) && (
          <Text className="text-callout text-ink">
            The first battle is the tutorial: the ball always catches it. The
            odds below are for later battles.
          </Text>
        )}
        <Field label="HP left">
          <Segmented options={HP_OPTIONS} value={hp} onChange={setHp} fill />
        </Field>
        <Field label="Status">
          <Segmented
            options={STATUS_OPTIONS}
            value={status}
            onChange={setStatus}
            fill
          />
        </Field>
        <View>
          {chances.map(({ name, chance }, i) => (
            <View key={name}>
              {i > 0 && <Divider />}
              <View className="flex-row items-center justify-between gap-3 py-2.5">
                <Text className="flex-1 text-body text-ink">{name}</Text>
                <Text
                  className="text-body font-semibold text-ink"
                  style={TABULAR}
                >
                  {chanceText(chance)}
                </Text>
              </View>
            </View>
          ))}
        </View>
        <Text className="text-caption text-ink-subtle">
          Per ball, with Emerald’s formula, which the GameCube games are
          reported to share (Dragonfly Cave). Assumes average HP.
        </Text>
      </Card>
    </View>
  );
}
