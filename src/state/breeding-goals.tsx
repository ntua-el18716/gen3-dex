import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  createBreedingGoal,
  parseBreedingGoals,
  serializeBreedingGoals,
  type BreedingGoal,
} from "@/lib/breeding-goals";
import { readPreference, writePreference } from "@/lib/preferences";

const STORAGE_KEY = "breeding-goals";

type BreedingGoalsStore = {
  goals: BreedingGoal[];
  addGoal: (
    input: Pick<
      BreedingGoal,
      "pokemonId" | "game" | "natureId" | "eggMoveIds" | "targetIvs"
    >,
  ) => BreedingGoal;
  updateGoal: (id: string, change: (g: BreedingGoal) => BreedingGoal) => void;
  deleteGoal: (id: string) => void;
  replaceGoals: (next: BreedingGoal[]) => void;
};

const BreedingGoalsContext = createContext<BreedingGoalsStore | null>(null);

export function BreedingGoalsProvider({ children }: { children: ReactNode }) {
  const [goals, setGoals] = useState<BreedingGoal[]>(() =>
    parseBreedingGoals(readPreference(STORAGE_KEY)),
  );

  useEffect(() => {
    writePreference(STORAGE_KEY, serializeBreedingGoals(goals));
  }, [goals]);

  const addGoal = useCallback(
    (
      input: Pick<
        BreedingGoal,
        "pokemonId" | "game" | "natureId" | "eggMoveIds" | "targetIvs"
      >,
    ) => {
      const created = createBreedingGoal(input);
      setGoals((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateGoal = useCallback(
    (id: string, change: (g: BreedingGoal) => BreedingGoal) => {
      setGoals((prev) =>
        prev.map((g) => (g.id === id ? { ...change(g), id } : g)),
      );
    },
    [],
  );

  const deleteGoal = useCallback((id: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== id));
  }, []);

  const replaceGoals = useCallback((next: BreedingGoal[]) => {
    setGoals(next);
  }, []);

  const value = useMemo<BreedingGoalsStore>(
    () => ({
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      replaceGoals,
    }),
    [goals, addGoal, updateGoal, deleteGoal, replaceGoals],
  );

  return <BreedingGoalsContext value={value}>{children}</BreedingGoalsContext>;
}

export function useBreedingGoals(): BreedingGoalsStore {
  const value = use(BreedingGoalsContext);
  if (!value) {
    throw new Error(
      "useBreedingGoals must be used inside <BreedingGoalsProvider>",
    );
  }
  return value;
}
