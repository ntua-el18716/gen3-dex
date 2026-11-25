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
  createSavedBreeder,
  parseBreedingGoals,
  parseSavedBreeders,
  serializeBreedingGoals,
  serializeSavedBreeders,
  type BreedingGoal,
  type SavedBreeder,
} from "@/lib/breeding-goals";
import { readPreference, writePreference } from "@/lib/preferences";

const GOALS_STORAGE_KEY = "breeding-goals";
const BREEDERS_STORAGE_KEY = "breeding-box";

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

  breeders: SavedBreeder[];
  addBreeder: (
    input: Pick<
      SavedBreeder,
      "pokemonId" | "gender" | "perfectIvs" | "natureId" | "note"
    >,
  ) => SavedBreeder;
  updateBreeder: (
    id: string,
    change: (b: SavedBreeder) => SavedBreeder,
  ) => void;
  deleteBreeder: (id: string) => void;
  replaceBreeders: (next: SavedBreeder[]) => void;
};

const BreedingGoalsContext = createContext<BreedingGoalsStore | null>(null);

export function BreedingGoalsProvider({ children }: { children: ReactNode }) {
  const [goals, setGoals] = useState<BreedingGoal[]>(() =>
    parseBreedingGoals(readPreference(GOALS_STORAGE_KEY)),
  );
  const [breeders, setBreeders] = useState<SavedBreeder[]>(() =>
    parseSavedBreeders(readPreference(BREEDERS_STORAGE_KEY)),
  );

  useEffect(() => {
    writePreference(GOALS_STORAGE_KEY, serializeBreedingGoals(goals));
  }, [goals]);

  useEffect(() => {
    writePreference(BREEDERS_STORAGE_KEY, serializeSavedBreeders(breeders));
  }, [breeders]);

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

  const addBreeder = useCallback(
    (
      input: Pick<
        SavedBreeder,
        "pokemonId" | "gender" | "perfectIvs" | "natureId" | "note"
      >,
    ) => {
      const created = createSavedBreeder(input);
      setBreeders((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateBreeder = useCallback(
    (id: string, change: (b: SavedBreeder) => SavedBreeder) => {
      setBreeders((prev) =>
        prev.map((b) => (b.id === id ? { ...change(b), id } : b)),
      );
    },
    [],
  );

  const deleteBreeder = useCallback((id: string) => {
    setBreeders((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const replaceBreeders = useCallback((next: SavedBreeder[]) => {
    setBreeders(next);
  }, []);

  const value = useMemo<BreedingGoalsStore>(
    () => ({
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      replaceGoals,
      breeders,
      addBreeder,
      updateBreeder,
      deleteBreeder,
      replaceBreeders,
    }),
    [
      goals,
      addGoal,
      updateGoal,
      deleteGoal,
      replaceGoals,
      breeders,
      addBreeder,
      updateBreeder,
      deleteBreeder,
      replaceBreeders,
    ],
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
