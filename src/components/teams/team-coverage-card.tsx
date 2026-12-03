import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Sprite } from "@/components/sprite";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Divider,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import type { Game, PokemonType } from "@/db/schema";
import type { TeamMemberDetail } from "@/db/team-queries";
import { titleCase } from "@/lib/pokemon-format";
import {
  analyzeTeamCoverage,
  formatDefenseMultiplier,
  typeEffectiveness,
  type TeamTypeRow,
} from "@/lib/type-matchups";

type CoverageMode = "defense" | "offense" | "matrix";
type MatrixAxis = "defense" | "offense";

function defenseCellStyle(m: number): { bg: string; text: string } {
  if (m === 0)
    return { bg: "bg-sky-500/20", text: "text-sky-700 dark:text-sky-400" };
  if (m <= 0.25)
    return {
      bg: "bg-emerald-500/25",
      text: "text-emerald-700 dark:text-emerald-400",
    };
  if (m < 1)
    return {
      bg: "bg-emerald-500/15",
      text: "text-emerald-700 dark:text-emerald-400",
    };
  if (m >= 4)
    return { bg: "bg-red-500/25", text: "text-red-600 dark:text-red-400" };
  if (m > 1)
    return { bg: "bg-red-500/15", text: "text-red-600 dark:text-red-400" };
  return { bg: "bg-transparent", text: "text-ink-subtle" };
}

/**
 * Interactive Gen 3 team coverage analyzer:
 * - Defense: shared weaknesses, 4× flags, and tap-any-type per-member breakdown
 * - Offense: super-effective move coverage across all 17 types + move breakdown
 * - Matrix: full 17 × N per-member defensive or offensive matchup grid
 */
export function TeamCoverageCard({
  details,
  game,
}: {
  details: (TeamMemberDetail | null)[];
  game: Game;
}) {
  const db = useDb();
  const [mode, setMode] = useState<CoverageMode>("defense");
  const [matrixAxis, setMatrixAxis] = useState<MatrixAxis>("defense");
  const [selectedType, setSelectedType] = useState<PokemonType | null>(null);

  const chart = useMemo(() => getTypeChart(db), [db]);
  const valid = useMemo(
    () => details.filter((d): d is TeamMemberDetail => d !== null),
    [details],
  );

  const summary = useMemo(
    () =>
      analyzeTeamCoverage(
        valid.map((d) => ({
          type1: d.type1,
          type2: d.type2,
          abilityKey: d.abilityKey,
          attackingMoveTypes: d.moves
            .filter((m) => m.power > 0)
            .map((m) => m.type),
        })),
        chart,
      ),
    [valid, chart],
  );

  const selectedRow: TeamTypeRow | null = useMemo(
    () =>
      selectedType
        ? (summary.rows.find((r) => r.type === selectedType) ?? null)
        : null,
    [selectedType, summary.rows],
  );

  const toggleType = (type: PokemonType) =>
    setSelectedType((cur) => (cur === type ? null : type));

  return (
    <View className="gap-2">
      <SectionTitle
        action={
          <Segmented
            options={[
              { value: "defense" as const, label: "Defense" },
              { value: "offense" as const, label: "Offense" },
              { value: "matrix" as const, label: "Matrix" },
            ]}
            value={mode}
            onChange={(next) => {
              setMode(next);
              setSelectedType(null);
            }}
            small
          />
        }
      >
        Type coverage
      </SectionTitle>
      <Card className="gap-3 p-4">
        {mode === "defense" ? (
          <>
            {summary.unresistedWeaknesses.length > 0 ? (
              <View className="gap-1.5 rounded-tile bg-amber-500/15 p-3">
                <Text className="text-caption font-semibold text-ink">
                  Shared weaknesses with no resist:
                </Text>
                <View className="flex-row flex-wrap gap-1.5">
                  {summary.unresistedWeaknesses.map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => toggleType(t)}
                      className="flex-row items-center gap-1 rounded-full bg-surface px-2 py-0.5 active:opacity-70"
                    >
                      <TypeDot type={t} size={14} />
                      <Text className="text-caption font-semibold capitalize text-ink">
                        {t}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : (
              <View className="flex-row items-center gap-2 rounded-tile bg-emerald-500/15 px-3 py-2">
                <SymbolView
                  name={{
                    ios: "checkmark.shield.fill",
                    android: "verified_user",
                    web: "verified_user",
                  }}
                  tintColor="#059669"
                  size={15}
                />
                <Text className="text-caption font-semibold text-emerald-700 dark:text-emerald-400">
                  No shared unresisted weaknesses — solid defensive balance!
                </Text>
              </View>
            )}

            <View className="flex-row flex-wrap gap-1.5">
              {summary.rows.map((row) => {
                const netRisk = row.weak > row.resist && row.weak >= 2;
                const isSelected = selectedType === row.type;
                return (
                  <Pressable
                    key={row.type}
                    onPress={() => toggleType(row.type)}
                    accessibilityRole="button"
                    accessibilityLabel={`${titleCase(row.type)} defense: ${row.weak} weak, ${row.resist} resist`}
                    className={`flex-row items-center justify-between rounded-tile px-2 py-1.5 active:opacity-70 ${
                      isSelected
                        ? "bg-ink"
                        : netRisk
                          ? "bg-red-500/15"
                          : "bg-sunken"
                    }`}
                    style={{ width: "31.5%" }}
                  >
                    <TypeDot type={row.type} size={18} />
                    <View className="flex-row items-center gap-1">
                      <Text
                        className={`text-caption font-bold ${
                          isSelected
                            ? "text-canvas"
                            : row.weak > 0
                              ? "text-red-600 dark:text-red-400"
                              : "text-ink-subtle"
                        }`}
                        style={TABULAR}
                      >
                        {row.weak}W
                      </Text>
                      <Text
                        className={`text-caption font-bold ${
                          isSelected
                            ? "text-canvas/80"
                            : row.resist > 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-ink-subtle"
                        }`}
                        style={TABULAR}
                      >
                        {row.resist}R
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {selectedRow ? (
              <View className="gap-2 rounded-tile bg-sunken p-3">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-1.5">
                    <TypeDot type={selectedRow.type} size={18} />
                    <Text className="text-callout font-bold text-ink">
                      vs {titleCase(selectedRow.type)} attacks
                    </Text>
                  </View>
                  <Pressable onPress={() => setSelectedType(null)} hitSlop={6}>
                    <Text className="text-caption font-semibold text-accent">
                      Close
                    </Text>
                  </Pressable>
                </View>
                <View className="gap-1.5">
                  {valid.map((m, idx) => {
                    const mult = selectedRow.perMemberDefense[idx] ?? 1;
                    const tone = defenseCellStyle(mult);
                    return (
                      <View
                        key={`${m.pokemonId}-${idx}`}
                        className="flex-row items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5"
                      >
                        <View className="flex-row items-center gap-2">
                          <Sprite id={m.pokemonId} size={28} game={game} />
                          <Text className="text-caption font-semibold text-ink">
                            {m.name}
                          </Text>
                        </View>
                        <View className={`rounded-md px-2 py-0.5 ${tone.bg}`}>
                          <Text
                            className={`text-caption font-bold ${tone.text}`}
                            style={TABULAR}
                          >
                            {formatDefenseMultiplier(mult)}
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : (
              <Text className="text-caption text-ink-subtle">
                Tap any type to see each Pokémon’s exact multiplier. W = weak
                (2×/4×) · R = resist/immune (½×/¼×/0×).
              </Text>
            )}
          </>
        ) : mode === "offense" ? (
          !summary.hasDamagingMoves ? (
            <Text className="text-callout text-ink-muted">
              Add damaging moves to your Pokémon to see super-effective
              coverage.
            </Text>
          ) : (
            <>
              {summary.uncoveredDefenseTypes.length > 0 ? (
                <View className="gap-1.5">
                  <Text className="text-caption font-semibold text-ink-muted">
                    Not hit super-effectively (
                    {summary.uncoveredDefenseTypes.length}):
                  </Text>
                  <View className="flex-row flex-wrap gap-1.5">
                    {summary.uncoveredDefenseTypes.map((t) => (
                      <View
                        key={t}
                        className="flex-row items-center gap-1 rounded-full bg-sunken px-2 py-0.5"
                      >
                        <TypeDot type={t} size={14} />
                        <Text className="text-caption font-semibold capitalize text-ink">
                          {t}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ) : (
                <Text className="text-callout font-semibold text-emerald-700 dark:text-emerald-400">
                  Your moves hit all 17 types super-effectively!
                </Text>
              )}
              <Divider />
              <View className="flex-row flex-wrap gap-1.5">
                {summary.rows.map((row) => {
                  const isSelected = selectedType === row.type;
                  return (
                    <Pressable
                      key={row.type}
                      onPress={() => toggleType(row.type)}
                      accessibilityRole="button"
                      accessibilityLabel={`${titleCase(row.type)} offense: ${row.superEffectiveMoves} super-effective moves`}
                      className={`flex-row items-center justify-between rounded-tile px-2.5 py-1.5 active:opacity-70 ${
                        isSelected
                          ? "bg-ink"
                          : row.superEffectiveMoves > 0
                            ? "bg-sunken"
                            : "bg-sunken/40"
                      }`}
                      style={{
                        width: "31.5%",
                        opacity:
                          isSelected || row.superEffectiveMoves > 0 ? 1 : 0.55,
                      }}
                    >
                      <TypeDot type={row.type} size={18} />
                      <Text
                        className={`text-caption font-bold ${
                          isSelected
                            ? "text-canvas"
                            : row.superEffectiveMoves > 0
                              ? "text-ink"
                              : "text-ink-subtle"
                        }`}
                        style={TABULAR}
                      >
                        {row.superEffectiveMoves}× SE
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {selectedRow ? (
                <View className="gap-2 rounded-tile bg-sunken p-3">
                  <View className="flex-row items-center justify-between">
                    <View className="flex-row items-center gap-1.5">
                      <TypeDot type={selectedRow.type} size={18} />
                      <Text className="text-callout font-bold text-ink">
                        Hitting {titleCase(selectedRow.type)} (2×)
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => setSelectedType(null)}
                      hitSlop={6}
                    >
                      <Text className="text-caption font-semibold text-accent">
                        Close
                      </Text>
                    </Pressable>
                  </View>
                  {selectedRow.superEffectiveMoves === 0 ? (
                    <Text className="text-caption text-ink-muted">
                      No damaging move on this team hits{" "}
                      {titleCase(selectedRow.type)} super-effectively.
                    </Text>
                  ) : (
                    <View className="gap-1.5">
                      {valid.map((m, idx) => {
                        const seMoves = m.moves.filter(
                          (mv) =>
                            mv.power > 0 &&
                            typeEffectiveness(
                              mv.type,
                              selectedRow.type,
                              null,
                              chart,
                            ) > 1,
                        );
                        if (seMoves.length === 0) return null;
                        return (
                          <View
                            key={`${m.pokemonId}-${idx}`}
                            className="flex-row items-center justify-between gap-2 rounded-lg bg-surface px-2.5 py-1.5"
                          >
                            <View className="flex-row items-center gap-2">
                              <Sprite id={m.pokemonId} size={28} game={game} />
                              <Text className="text-caption font-semibold text-ink">
                                {m.name}
                              </Text>
                            </View>
                            <Text
                              className="flex-1 text-right text-caption font-medium text-accent"
                              numberOfLines={1}
                            >
                              {seMoves.map((mv) => mv.name).join(", ")}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              ) : (
                <Text className="text-caption text-ink-subtle">
                  Tap any type to see which Pokémon and moves hit it
                  super-effectively.
                </Text>
              )}
            </>
          )
        ) : (
          /* MATRIX VIEW: 17 Gen 3 types × all team members */
          <View className="gap-2.5">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-caption text-ink-muted">
                {matrixAxis === "defense"
                  ? "Incoming damage multiplier"
                  : "Super-effective move coverage"}
              </Text>
              <Segmented
                options={[
                  { value: "defense" as const, label: "Def" },
                  { value: "offense" as const, label: "Off" },
                ]}
                value={matrixAxis}
                onChange={setMatrixAxis}
                small
              />
            </View>

            {/* Sprite header row */}
            <View className="flex-row items-center gap-1 border-b border-line pb-1.5">
              <Text className="w-[74px] text-micro font-semibold text-ink-subtle">
                Type
              </Text>
              {valid.map((m, idx) => (
                <View
                  key={`${m.pokemonId}-${idx}`}
                  className="flex-1 items-center"
                >
                  <Sprite id={m.pokemonId} size={26} game={game} />
                </View>
              ))}
              <Text className="w-9 text-right text-micro font-semibold text-ink-subtle">
                {matrixAxis === "defense" ? "W/R" : "SE"}
              </Text>
            </View>

            {/* 17 type rows */}
            <View className="gap-1">
              {summary.rows.map((row) => {
                const netRisk =
                  matrixAxis === "defense" &&
                  row.weak > row.resist &&
                  row.weak >= 2;
                return (
                  <View
                    key={row.type}
                    className={`flex-row items-center gap-1 rounded-lg py-0.5 ${
                      netRisk ? "bg-red-500/10" : ""
                    }`}
                  >
                    <View className="w-[74px] flex-row items-center gap-1.5 pl-0.5">
                      <TypeDot type={row.type} size={15} />
                      <Text
                        className="text-micro font-semibold text-ink"
                        numberOfLines={1}
                      >
                        {titleCase(row.type)}
                      </Text>
                    </View>

                    {matrixAxis === "defense"
                      ? row.perMemberDefense.map((m, idx) => {
                          const tone = defenseCellStyle(m);
                          return (
                            <View
                              key={idx}
                              className={`flex-1 items-center justify-center rounded py-0.5 ${tone.bg}`}
                            >
                              <Text
                                className={`text-micro font-bold ${tone.text}`}
                                style={TABULAR}
                              >
                                {m === 1 ? "·" : formatDefenseMultiplier(m)}
                              </Text>
                            </View>
                          );
                        })
                      : row.perMemberOffense.map((hits, idx) => (
                          <View
                            key={idx}
                            className={`flex-1 items-center justify-center rounded py-0.5 ${
                              hits ? "bg-emerald-500/20" : "bg-transparent"
                            }`}
                          >
                            <Text
                              className={`text-micro font-bold ${
                                hits
                                  ? "text-emerald-700 dark:text-emerald-400"
                                  : "text-ink-subtle"
                              }`}
                              style={TABULAR}
                            >
                              {hits ? "2×" : "·"}
                            </Text>
                          </View>
                        ))}

                    <View className="w-9 items-end pr-0.5">
                      {matrixAxis === "defense" ? (
                        <Text
                          className="text-micro font-bold text-ink-muted"
                          style={TABULAR}
                        >
                          <Text
                            className={
                              row.weak > 0
                                ? "text-red-600 dark:text-red-400"
                                : "text-ink-subtle"
                            }
                          >
                            {row.weak}
                          </Text>
                          /
                          <Text
                            className={
                              row.resist > 0
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-ink-subtle"
                            }
                          >
                            {row.resist}
                          </Text>
                        </Text>
                      ) : (
                        <Text
                          className={`text-micro font-bold ${
                            row.superEffectiveMoves > 0
                              ? "text-emerald-700 dark:text-emerald-400"
                              : "text-ink-subtle"
                          }`}
                          style={TABULAR}
                        >
                          {row.superEffectiveMoves}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </Card>
    </View>
  );
}
