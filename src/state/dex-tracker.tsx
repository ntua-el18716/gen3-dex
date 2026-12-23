import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { GAMES, type Game } from "@/db/schema";
import {
  livingDexSets,
  parseDexTracker,
  serializeDexTracker,
  toggleCaughtInState,
  toggleShinyInState,
  type DexTrackerState,
} from "@/lib/dex-tracker";
import { readPreference, writePreference } from "@/lib/preferences";

const STORAGE_KEY = "dex-tracker";

type DexTrackerStore = {
  state: DexTrackerState;
  isCaught: (game: Game, pokemonId: number) => boolean;
  isShiny: (game: Game, pokemonId: number) => boolean;
  toggleCaught: (game: Game, pokemonId: number) => void;
  toggleShiny: (game: Game, pokemonId: number) => void;
  caughtSetFor: (game: Game) => ReadonlySet<number>;
  shinySetFor: (game: Game) => ReadonlySet<number>;
  livingCaught: ReadonlySet<number>;
  livingShiny: ReadonlySet<number>;
  clearGame: (game: Game) => void;
  replaceState: (next: DexTrackerState) => void;
};

const DexTrackerContext = createContext<DexTrackerStore | null>(null);

export function DexTrackerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DexTrackerState>(() =>
    parseDexTracker(readPreference(STORAGE_KEY)),
  );

  useEffect(() => {
    writePreference(STORAGE_KEY, serializeDexTracker(state));
  }, [state]);

  const toggleCaught = useCallback((game: Game, pokemonId: number) => {
    setState((s) => toggleCaughtInState(s, game, pokemonId));
  }, []);

  const toggleShiny = useCallback((game: Game, pokemonId: number) => {
    setState((s) => toggleShinyInState(s, game, pokemonId));
  }, []);

  const clearGame = useCallback((game: Game) => {
    setState((s) => ({ ...s, [game]: { caught: [], shiny: [] } }));
  }, []);

  const replaceState = useCallback((next: DexTrackerState) => {
    setState(next);
  }, []);

  const value = useMemo<DexTrackerStore>(() => {
    const caughtByGame = Object.fromEntries(
      GAMES.map((g) => [g, new Set(state[g].caught)]),
    ) as Record<Game, Set<number>>;
    const shinyByGame = Object.fromEntries(
      GAMES.map((g) => [g, new Set(state[g].shiny)]),
    ) as Record<Game, Set<number>>;
    const living = livingDexSets(state);

    return {
      state,
      isCaught: (game, id) => caughtByGame[game].has(id),
      isShiny: (game, id) => shinyByGame[game].has(id),
      toggleCaught,
      toggleShiny,
      caughtSetFor: (game) => caughtByGame[game],
      shinySetFor: (game) => shinyByGame[game],
      livingCaught: living.caught,
      livingShiny: living.shiny,
      clearGame,
      replaceState,
    };
  }, [state, toggleCaught, toggleShiny, clearGame, replaceState]);

  return <DexTrackerContext value={value}>{children}</DexTrackerContext>;
}

export function useDexTracker(): DexTrackerStore {
  const value = use(DexTrackerContext);
  if (!value) {
    throw new Error("useDexTracker must be used inside <DexTrackerProvider>");
  }
  return value;
}
