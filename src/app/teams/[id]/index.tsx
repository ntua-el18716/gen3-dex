import { LinearGradient } from "expo-linear-gradient";
import { Link, router, Stack, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";

import { ItemIcon } from "@/components/item-icon";
import { PokeballMark } from "@/components/pokeball-mark";
import { useTypeGradient } from "@/components/pokemon-row";
import { Sprite } from "@/components/sprite";
import { StatCells } from "@/components/stat-cells";
import { PurposeIcon } from "@/components/teams/purpose-icon";
import { TypeDot } from "@/components/type-badge";
import {
  Card,
  Chevron,
  Divider,
  Label,
  Pills,
  SectionTitle,
  Segmented,
  TABULAR,
} from "@/components/ui";
import { useDb } from "@/db";
import { getTypeChart } from "@/db/damage-queries";
import { GAMES } from "@/db/schema";
import { getTeamDetails, type TeamMemberDetail } from "@/db/team-queries";
import { GAME_INFO } from "@/lib/games";
import { issueText, natureEffect, purposeName } from "@/lib/team-labels";
import {
  isFrontier,
  MAX_TEAM_SIZE,
  TEAM_PURPOSES,
  teamIssues,
  withPurpose,
  type Team,
  type TeamMember,
} from "@/lib/teams";
import { analyzeTeamCoverage } from "@/lib/type-matchups";
import { useTeam, useTeams } from "@/state/teams";
import { useColors } from "@/theme/theme";

const GAME_OPTIONS = GAMES.map((g) => ({
  value: g,
  label: GAME_INFO[g].short,
  a11yLabel: GAME_INFO[g].name,
}));

/** One team: its name and purpose, its Pokémon, and whether it can enter. */
export default function TeamScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const team = useTeam(id);
  if (!team) {
    return (
      <View className="flex-1 items-center justify-center">
        <Stack.Screen options={{ title: "Team" }} />
        <Text className="text-body text-ink-muted">
          This team no longer exists.
        </Text>
      </View>
    );
  }
  return <TeamEditor team={team} />;
}

function TeamEditor({ team }: { team: Team }) {
  const db = useDb();
  const colors = useColors();
  const { addTeams, updateTeam, deleteTeam } = useTeams();
  const change = (patch: Partial<Team>) =>
    updateTeam(team.id, (t) => ({ ...t, ...patch }));
  const details = useMemo(() => getTeamDetails(db, team), [db, team]);
  const issues = teamIssues(team);

  const duplicateTeam = () => {
    const [copyId] = addTeams([
      {
        name: team.name ? `${team.name} (Copy)` : "Untitled team (Copy)",
        game: team.game,
        purpose: team.purpose,
        levelMode: team.levelMode,
        note: team.note,
        members: team.members.map((m) => ({
          ...m,
          moveIds: [...m.moveIds],
          evs: { ...m.evs },
          ivs: { ...m.ivs },
        })),
      },
    ]);
    if (copyId) {
      router.replace({ pathname: "/teams/[id]", params: { id: copyId } });
    }
  };

  return (
    <ScrollView
      contentContainerClassName="gap-6 px-4 pb-12 pt-3"
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: team.name || "Team" }} />

      {/* Team setup card */}
      <Card className="gap-4 p-4">
        <View className="flex-row items-center gap-3">
          <PurposeIcon purpose={team.purpose} game={team.game} size={42} />
          <View className="flex-1 flex-row items-center rounded-tile bg-sunken/60 px-3">
            <TextInput
              className="min-h-[44px] flex-1 py-1.5 text-headline font-bold text-ink outline-none"
              style={{ textAlignVertical: "center" }}
              placeholder="Name this team"
              placeholderTextColor={colors["ink-subtle"]}
              value={team.name}
              onChangeText={(name) => change({ name })}
              maxLength={40}
            />
            <SymbolView
              name={{ ios: "pencil", android: "edit", web: "edit" }}
              tintColor={colors["ink-subtle"]}
              size={15}
            />
          </View>
        </View>

        <Divider />

        <View className="gap-2">
          <Label>Purpose</Label>
          <Pills
            options={TEAM_PURPOSES.map((p) => ({
              value: p,
              label: purposeName(p).replace("Battle ", ""),
              a11yLabel: purposeName(p),
              left: <PurposeIcon purpose={p} game={team.game} size={28} />,
            }))}
            value={team.purpose}
            onChange={(p) => updateTeam(team.id, (t) => withPurpose(t, p))}
          />
        </View>

        <View className="gap-2">
          <Label>{isFrontier(team.purpose) ? "Level mode" : "Game"}</Label>
          {isFrontier(team.purpose) ? (
            <Segmented
              options={[
                { value: "50", label: "Level 50" },
                { value: "open", label: "Open Level" },
              ]}
              value={team.levelMode}
              onChange={(levelMode) => change({ levelMode })}
              fill
            />
          ) : (
            <Segmented
              options={GAME_OPTIONS}
              value={team.game}
              onChange={(game) => change({ game })}
              tone="accent"
              fill
            />
          )}
        </View>
      </Card>

      {issues.length > 0 && team.members.length > 0 && (
        <View className="flex-row gap-3 rounded-card bg-amber-500/15 p-4">
          <SymbolView
            name={{
              ios: "exclamationmark.triangle.fill",
              android: "warning",
              web: "warning",
            }}
            tintColor="#D97706"
            size={22}
          />
          <View className="flex-1 gap-1">
            <Text className="text-body font-semibold text-ink">
              Can’t enter the {purposeName(team.purpose)} yet
            </Text>
            {issues.map((issue, i) => (
              <Text key={i} className="text-callout text-ink-muted">
                {issueText(issue, (slot) => details[slot]?.name ?? "A Pokémon")}
              </Text>
            ))}
          </View>
        </View>
      )}

      <View className="gap-2">
        <SectionTitle
          action={
            <Text className="text-callout text-ink-subtle" style={TABULAR}>
              {team.members.length} of {MAX_TEAM_SIZE}
            </Text>
          }
        >
          Pokémon
        </SectionTitle>
        {team.members.map((member, slot) => (
          <MemberCard
            key={slot}
            team={team}
            slot={slot}
            member={member}
            detail={details[slot] ?? null}
          />
        ))}
        {team.members.length < MAX_TEAM_SIZE && (
          <Link
            href={{
              pathname: "/teams/[id]/pick",
              params: { id: team.id, field: "species", slot: "new" },
            }}
            asChild
          >
            <Pressable
              role="button"
              className="h-16 flex-row items-center justify-center gap-2 rounded-card border border-dashed border-accent/40 bg-surface active:opacity-70"
            >
              <SymbolView
                name={{
                  ios: "plus.circle.fill",
                  android: "add_circle",
                  web: "add_circle",
                }}
                tintColor={colors.accent}
                size={20}
              />
              <Text className="text-body font-semibold text-accent">
                Add a Pokémon
              </Text>
            </Pressable>
          </Link>
        )}
      </View>

      {team.members.length > 0 && <TeamCoverageCard details={details} />}

      <View className="gap-2">
        <SectionTitle>Notes</SectionTitle>
        <TextInput
          className="min-h-24 rounded-card bg-surface p-4 text-body text-ink outline-none"
          placeholder="Leads, strategy, what to watch for"
          placeholderTextColor={colors["ink-subtle"]}
          value={team.note}
          onChangeText={(note) => change({ note })}
          multiline
          textAlignVertical="top"
          maxLength={1000}
        />
      </View>

      <View className="flex-row gap-2.5">
        {team.members.length > 0 && (
          <Link
            href={{ pathname: "/teams/[id]/export", params: { id: team.id } }}
            asChild
          >
            <Pressable
              role="button"
              className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-70"
            >
              <SymbolView
                name={{
                  ios: "square.and.arrow.up",
                  android: "share",
                  web: "share",
                }}
                tintColor={colors.accent}
                size={18}
              />
              <Text className="text-callout font-semibold text-accent">
                Share text
              </Text>
            </Pressable>
          </Link>
        )}
        <Pressable
          onPress={duplicateTeam}
          role="button"
          className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-tile bg-surface active:opacity-70"
        >
          <SymbolView
            name={{
              ios: "doc.on.doc",
              android: "content_copy",
              web: "content_copy",
            }}
            tintColor={colors.ink}
            size={18}
          />
          <Text className="text-callout font-semibold text-ink">Duplicate</Text>
        </Pressable>
      </View>

      <DeleteButton
        onDelete={() => {
          router.back();
          deleteTeam(team.id);
        }}
      />
    </ScrollView>
  );
}

function TeamCoverageCard({
  details,
}: {
  details: (TeamMemberDetail | null)[];
}) {
  const db = useDb();
  const [mode, setMode] = useState<"defense" | "offense">("defense");
  const summary = useMemo(() => {
    const valid = details.filter((d): d is TeamMemberDetail => d !== null);
    return analyzeTeamCoverage(
      valid.map((d) => ({
        type1: d.type1,
        type2: d.type2,
        abilityKey: d.abilityKey,
        attackingMoveTypes: d.moves
          .filter((m) => m.power > 0)
          .map((m) => m.type),
      })),
      getTypeChart(db),
    );
  }, [db, details]);

  return (
    <View className="gap-2">
      <SectionTitle
        action={
          <Segmented
            options={[
              { value: "defense" as const, label: "Defense" },
              { value: "offense" as const, label: "Offense" },
            ]}
            value={mode}
            onChange={setMode}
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
                    <View
                      key={t}
                      className="flex-row items-center gap-1 rounded-full bg-surface px-2 py-0.5"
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
                <Text className="text-caption font-semibold text-emerald-600">
                  No shared unresisted weaknesses — solid defensive balance!
                </Text>
              </View>
            )}
            <View className="flex-row flex-wrap gap-1.5">
              {summary.rows.map((row) => {
                const netRisk = row.weak > row.resist && row.weak >= 2;
                return (
                  <View
                    key={row.type}
                    className={`flex-row items-center justify-between rounded-tile px-2 py-1.5 ${
                      netRisk ? "bg-red-500/15" : "bg-sunken"
                    }`}
                    style={{ width: "31.5%" }}
                  >
                    <TypeDot type={row.type} size={18} />
                    <View className="flex-row items-center gap-1.5">
                      <Text
                        className={`text-caption font-bold ${
                          row.weak > 0 ? "text-red-500" : "text-ink-subtle"
                        }`}
                        style={TABULAR}
                      >
                        {row.weak}W
                      </Text>
                      <Text
                        className={`text-caption font-bold ${
                          row.resist > 0
                            ? "text-emerald-600"
                            : "text-ink-subtle"
                        }`}
                        style={TABULAR}
                      >
                        {row.resist}R
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
            <Text className="text-caption text-ink-subtle">
              W = team members weak (2×/4×) · R = resistant or immune (½×/¼×/0×)
            </Text>
          </>
        ) : !summary.hasDamagingMoves ? (
          <Text className="text-callout text-ink-muted">
            Add damaging moves to your Pokémon to see super-effective coverage.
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
              <Text className="text-callout font-semibold text-emerald-600">
                Your moves hit all 17 types super-effectively!
              </Text>
            )}
            <Divider />
            <View className="flex-row flex-wrap gap-1.5">
              {summary.rows.map((row) => (
                <View
                  key={row.type}
                  className={`flex-row items-center justify-between rounded-tile px-2.5 py-1.5 ${
                    row.superEffectiveMoves > 0 ? "bg-sunken" : "bg-sunken/40"
                  }`}
                  style={{
                    width: "31.5%",
                    opacity: row.superEffectiveMoves > 0 ? 1 : 0.55,
                  }}
                >
                  <TypeDot type={row.type} size={18} />
                  <Text
                    className={`text-caption font-bold ${
                      row.superEffectiveMoves > 0
                        ? "text-ink"
                        : "text-ink-subtle"
                    }`}
                    style={TABULAR}
                  >
                    {row.superEffectiveMoves}× SE
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </Card>
    </View>
  );
}

/** A member in full, tinted in its own colours; opens its editor. */
function MemberCard({
  team,
  slot,
  member,
  detail,
}: {
  team: Team;
  slot: number;
  member: TeamMember;
  detail: TeamMemberDetail | null;
}) {
  const gradient = useTypeGradient({
    id: member.pokemonId,
    type1: detail?.type1 ?? "normal",
    type2: detail?.type2 ?? null,
  });
  return (
    <Link
      href={{
        pathname: "/teams/[id]/member/[slot]",
        params: { id: team.id, slot },
      }}
      asChild
    >
      <Pressable className="overflow-hidden rounded-card active:opacity-70">
        <LinearGradient
          colors={gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0.6 }}
          style={{ position: "absolute", inset: 0 }}
        />
        <PokeballMark
          size={120}
          style={{ position: "absolute", left: -22, top: -22 }}
        />
        <View className="gap-3 p-4">
          <View className="flex-row items-center gap-3">
            <Sprite id={member.pokemonId} size={72} game={team.game} />
            <View className="flex-1 gap-1">
              <View className="flex-row items-center gap-2">
                <Text
                  className="flex-shrink text-headline font-bold text-ink"
                  numberOfLines={1}
                >
                  {detail?.name ?? "Unknown Pokémon"}
                </Text>
                <View className="rounded-md bg-surface/70 px-1.5 py-0.5">
                  <Text
                    className="text-micro font-semibold text-ink-muted"
                    style={TABULAR}
                  >
                    Lv. {member.level}
                  </Text>
                </View>
                {detail && (
                  <View className="ml-auto flex-row items-center gap-1">
                    <TypeDot type={detail.type1} size={20} />
                    {detail.type2 && <TypeDot type={detail.type2} size={20} />}
                    <Chevron />
                  </View>
                )}
              </View>
              {detail && (
                <>
                  <View className="flex-row flex-wrap items-center gap-1">
                    {detail.itemName && member.itemId !== null ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          router.push({
                            pathname: "/item/[id]",
                            params: { id: member.itemId! },
                          });
                        }}
                        hitSlop={4}
                        className="flex-row items-center gap-1 active:opacity-60"
                      >
                        <ItemIcon id={member.itemId} size={18} />
                        <Text className="text-callout font-semibold text-ink underline decoration-ink-subtle">
                          {detail.itemName}
                        </Text>
                      </Pressable>
                    ) : (
                      <Text className="text-callout text-ink-muted">
                        No item
                      </Text>
                    )}
                    {detail.abilityName ? (
                      <Text
                        className="text-callout text-ink-muted"
                        numberOfLines={1}
                      >
                        · {detail.abilityName}
                      </Text>
                    ) : null}
                  </View>
                  <Text className="text-callout text-ink-muted">
                    <Text className="font-semibold text-ink">
                      {detail.nature.name}
                    </Text>
                    {"  "}
                    {natureEffect(detail.nature)}
                  </Text>
                </>
              )}
            </View>
          </View>
          {detail &&
            (detail.moves.length > 0 ? (
              <View className="flex-row flex-wrap gap-1.5">
                {detail.moves.map((m) => (
                  <Pressable
                    key={m.id}
                    onPress={(e) => {
                      e.stopPropagation();
                      router.push({
                        pathname: "/move/[id]",
                        params: { id: m.id },
                      });
                    }}
                    className="w-[48.5%] flex-row items-center gap-1.5 rounded-lg bg-surface/85 py-1.5 pl-1.5 pr-2.5 active:opacity-60"
                  >
                    <TypeDot type={m.type} size={18} />
                    <Text
                      className="flex-1 text-callout font-semibold text-ink"
                      numberOfLines={1}
                    >
                      {m.name}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text className="text-callout text-ink-muted">
                No moves yet. Tap to choose them.
              </Text>
            ))}
          {detail && (
            <StatCells stats={detail.stats} nature={detail.nature} strip />
          )}
        </View>
      </Pressable>
    </Link>
  );
}

/** Deleting can't be undone, so it asks once, in place. */
function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Pressable
        onPress={() => setAsking(true)}
        role="button"
        className="h-11 items-center justify-center active:opacity-60"
      >
        <Text className="text-body font-semibold text-red-500">
          Delete team
        </Text>
      </Pressable>
    );
  }
  return (
    <View className="items-center gap-3">
      <Text className="text-callout text-ink-muted">
        Delete this team for good?
      </Text>
      <View className="flex-row gap-2">
        <Pressable
          onPress={() => setAsking(false)}
          role="button"
          className="h-11 justify-center rounded-full bg-surface px-5 active:opacity-60"
        >
          <Text className="text-body font-semibold text-ink">Keep it</Text>
        </Pressable>
        <Pressable
          onPress={onDelete}
          role="button"
          className="h-11 justify-center rounded-full bg-red-500 px-5 active:opacity-60"
        >
          <Text className="text-body font-semibold text-white">
            Delete team
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
