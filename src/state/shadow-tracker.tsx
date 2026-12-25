import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { OrreGame } from "@/db/schema";
import { readPreference, writePreference } from "@/lib/preferences";
import {
  parseShadowTracker,
  serializeShadowTracker,
  withShadowStatus,
  type ShadowStatus,
  type ShadowTrackerState,
} from "@/lib/shadow-tracker";

const STORAGE_KEY = "shadow-tracker";

type ShadowTrackerStore = {
  state: ShadowTrackerState;
  setStatus: (game: OrreGame, pokemonId: number, status: ShadowStatus) => void;
  replaceState: (next: ShadowTrackerState) => void;
};

const ShadowTrackerContext = createContext<ShadowTrackerStore | null>(null);

/** Which Shadow Pokémon the user has snagged and purified, saved on every change. */
export function ShadowTrackerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() =>
    parseShadowTracker(readPreference(STORAGE_KEY)),
  );
  const replaceState = useCallback((next: ShadowTrackerState) => {
    setState(next);
    writePreference(STORAGE_KEY, serializeShadowTracker(next));
  }, []);
  const setStatus = useCallback(
    (game: OrreGame, pokemonId: number, status: ShadowStatus) =>
      replaceState(withShadowStatus(state, game, pokemonId, status)),
    [replaceState, state],
  );
  const value = useMemo(
    () => ({ state, setStatus, replaceState }),
    [state, setStatus, replaceState],
  );
  return <ShadowTrackerContext value={value}>{children}</ShadowTrackerContext>;
}

export function useShadowTracker(): ShadowTrackerStore {
  const value = use(ShadowTrackerContext);
  if (!value) {
    throw new Error(
      "useShadowTracker must be used inside <ShadowTrackerProvider>",
    );
  }
  return value;
}
