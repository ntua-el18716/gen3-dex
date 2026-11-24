import { SymbolView } from "expo-symbols";
import { useDeferredValue, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { BreedingRulesTab } from "@/components/breeding/breeding-rules-tab";
import { GoalCard, type NatureInfo } from "@/components/breeding/goal-card";
import {
  GoalModal,
  type BreedingGoalInput,
} from "@/components/breeding/goal-modal";
import { PartnersModal } from "@/components/breeding/partners-modal";
import { GamePicker } from "@/components/game-picker";
import { ItemIcon } from "@/components/item-icon";
import { ScreenHeader } from "@/components/screen-header";
import { Sprite } from "@/components/sprite";
import { Card, IconButton, Segmented } from "@/components/ui";
import { useDb } from "@/db";
import {
  getBreedingGoalMeta,
  type BreedingGoalMeta,
} from "@/db/breeding-queries";
import { listNatures } from "@/db/team-queries";
import type { BreedingGoal } from "@/lib/breeding-goals";
import { GAME_INFO } from "@/lib/games";
import { useBreedingGoals } from "@/state/breeding-goals";
import { useCurrentGame } from "@/state/current-game";
import { useColors } from "@/theme/theme";

type BreedingTab = "goals" | "rules";

const ITEM_EVERSTONE = 195;

/** Optional Breeding tab: Goal Pokémon planner (Egg Groups, Egg Moves, Nature, 31-IV odds) & Gen 3 Rules. */
export default function BreedingScreen() {
  const db = useDb();
  const colors = useColors();
  const { game } = useCurrentGame();
  const deferredGame = useDeferredValue(game);
  const { goals, addGoal, updateGoal, deleteGoal } = useBreedingGoals();

  const [tab, setTab] = useState<BreedingTab>("goals");
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<BreedingGoal | null>(null);
  const [partnersTarget, setPartnersTarget] = useState<{
    meta: BreedingGoalMeta;
    game: BreedingGoal["game"];
  } | null>(null);

  const naturesById = useMemo(() => {
    const map = new Map<number, NatureInfo>();
    for (const n of listNatures(db)) map.set(n.id, n);
    return map;
  }, [db]);

  const resolvedGoals = useMemo(
    () =>
      goals
        .map((goal) => {
          const meta = getBreedingGoalMeta(db, goal.pokemonId, goal.game);
          return meta ? { goal, meta } : null;
        })
        .filter(
          (item): item is { goal: BreedingGoal; meta: BreedingGoalMeta } =>
            item !== null,
        ),
    [db, goals],
  );

  const openNewGoal = () => {
    setEditingGoal(null);
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal: BreedingGoal) => {
    setEditingGoal(goal);
    setGoalModalOpen(true);
  };

  const handleSaveGoal = (input: BreedingGoalInput) => {
    if (editingGoal) {
      updateGoal(editingGoal.id, (prev) => ({
        ...prev,
        pokemonId: input.pokemonId,
        game: input.game,
        natureId: input.natureId,
        eggMoveIds: [...input.eggMoveIds],
        targetIvs: [...input.targetIvs],
        eggMovesDone: input.eggMoveIds.length === 0 ? true : prev.eggMovesDone,
        natureDone: input.natureId === null ? true : prev.natureDone,
      }));
    } else {
      addGoal(input);
    }
    setTab("goals");
  };

  return (
    <View className="flex-1">
      <ScrollView contentContainerClassName="pb-12">
        <ScreenHeader
          title="Breeding"
          subtitle={`Goal planner & Gen 3 IV odds · ${GAME_INFO[game].name}`}
          actions={
            <IconButton
              name={{ ios: "plus", android: "add", web: "add" }}
              label="New breeding goal"
              onPress={openNewGoal}
            />
          }
        >
          <GamePicker />
          <Segmented
            fill
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "goals",
                label: "Goals",
                count: goals.length > 0 ? goals.length : undefined,
              },
              { value: "rules", label: "IVs & Rules" },
            ]}
          />
        </ScreenHeader>

        <View className="px-4 pt-2">
          {tab === "goals" ? (
            resolvedGoals.length === 0 ? (
              <Card className="items-center gap-4 px-5 py-7">
                <View className="flex-row items-center gap-2">
                  <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken">
                    <Sprite id={373} size={42} game={deferredGame} />
                  </View>
                  <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken">
                    <ItemIcon id={ITEM_EVERSTONE} size={30} />
                  </View>
                  <View className="h-12 w-12 items-center justify-center rounded-tile bg-sunken">
                    <Sprite id={132} size={40} game={deferredGame} />
                  </View>
                </View>

                <View className="items-center gap-1.5">
                  <Text className="text-title font-bold text-ink">
                    Plan a Goal Pokémon
                  </Text>
                  <Text className="text-center text-callout text-ink-muted">
                    Pick a target Pokémon, Egg Moves, Nature, and 31 IVs — like
                    a 3×31 Battle Frontier sweeper. Track your parents&apos; 31
                    IVs for exact Gen 3 hatch odds and Egg Group partners.
                  </Text>
                </View>

                <Pressable
                  onPress={openNewGoal}
                  role="button"
                  className="h-11 w-full flex-row items-center justify-center gap-2 rounded-tile bg-accent active:opacity-75"
                >
                  <SymbolView
                    name={{ ios: "plus", android: "add", web: "add" }}
                    tintColor={colors["on-accent"]}
                    size={16}
                  />
                  <Text className="text-body font-bold text-on-accent">
                    New Breeding Goal
                  </Text>
                </Pressable>
              </Card>
            ) : (
              <View className="gap-4">
                {resolvedGoals.map(({ goal, meta }) => (
                  <GoalCard
                    key={goal.id}
                    goal={goal}
                    meta={meta}
                    nature={
                      goal.natureId !== null
                        ? (naturesById.get(goal.natureId) ?? null)
                        : null
                    }
                    onUpdate={(change) => updateGoal(goal.id, change)}
                    onEdit={() => openEditGoal(goal)}
                    onDelete={() => deleteGoal(goal.id)}
                    onOpenPartners={() =>
                      setPartnersTarget({ meta, game: goal.game })
                    }
                  />
                ))}
              </View>
            )
          ) : (
            <BreedingRulesTab game={deferredGame} />
          )}
        </View>
      </ScrollView>

      <GoalModal
        visible={goalModalOpen}
        game={game}
        editing={editingGoal}
        onClose={() => {
          setGoalModalOpen(false);
          setEditingGoal(null);
        }}
        onSave={handleSaveGoal}
      />

      <PartnersModal
        visible={partnersTarget !== null}
        meta={partnersTarget?.meta ?? null}
        game={partnersTarget?.game ?? game}
        onClose={() => setPartnersTarget(null)}
      />
    </View>
  );
}
