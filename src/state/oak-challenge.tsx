import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { Game } from "@/db/schema";
import type { OakChoices } from "@/lib/oak-challenge";
import {
  parseOakState,
  resetOakGameInState,
  serializeOakState,
  setOakActiveSectionInState,
  setOakBatchCaughtInState,
  setOakSyncInState,
  toggleOakCaughtInState,
  updateOakChoicesInState,
  type OakChallengeState,
} from "@/lib/oak-state";
import { readPreference, writePreference } from "@/lib/preferences";

const STORAGE_KEY = "oak-challenge";

type OakChallengeStore = {
  state: OakChallengeState;
  toggleCaught: (game: Game, pokemonId: number) => void;
  setBatchCaught: (
    game: Game,
    pokemonIds: readonly number[],
    caught: boolean,
  ) => void;
  updateChoices: (game: Game, patch: Partial<OakChoices>) => void;
  setSyncWithDex: (game: Game, sync: boolean) => void;
  setActiveSection: (game: Game, sectionId: string | null) => void;
  resetGame: (game: Game) => void;
  replaceState: (next: OakChallengeState) => void;
};

const OakChallengeContext = createContext<OakChallengeStore | null>(null);

export function OakChallengeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<OakChallengeState>(() =>
    parseOakState(readPreference(STORAGE_KEY)),
  );

  useEffect(() => {
    writePreference(STORAGE_KEY, serializeOakState(state));
  }, [state]);

  const toggleCaught = useCallback((game: Game, pokemonId: number) => {
    setState((s) => toggleOakCaughtInState(s, game, pokemonId));
  }, []);

  const setBatchCaught = useCallback(
    (game: Game, pokemonIds: readonly number[], caught: boolean) => {
      setState((s) => setOakBatchCaughtInState(s, game, pokemonIds, caught));
    },
    [],
  );

  const updateChoices = useCallback(
    (game: Game, patch: Partial<OakChoices>) => {
      setState((s) => updateOakChoicesInState(s, game, patch));
    },
    [],
  );

  const setSyncWithDex = useCallback((game: Game, sync: boolean) => {
    setState((s) => setOakSyncInState(s, game, sync));
  }, []);

  const setActiveSection = useCallback(
    (game: Game, sectionId: string | null) => {
      setState((s) => setOakActiveSectionInState(s, game, sectionId));
    },
    [],
  );

  const resetGame = useCallback((game: Game) => {
    setState((s) => resetOakGameInState(s, game));
  }, []);

  const replaceState = useCallback((next: OakChallengeState) => {
    setState(next);
  }, []);

  const value = useMemo<OakChallengeStore>(
    () => ({
      state,
      toggleCaught,
      setBatchCaught,
      updateChoices,
      setSyncWithDex,
      setActiveSection,
      resetGame,
      replaceState,
    }),
    [
      state,
      toggleCaught,
      setBatchCaught,
      updateChoices,
      setSyncWithDex,
      setActiveSection,
      resetGame,
      replaceState,
    ],
  );

  return <OakChallengeContext value={value}>{children}</OakChallengeContext>;
}

export function useOakChallenge(): OakChallengeStore {
  const value = use(OakChallengeContext);
  if (!value) {
    throw new Error(
      "useOakChallenge must be used inside <OakChallengeProvider>",
    );
  }
  return value;
}
