import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { readPreference, writePreference } from "@/lib/preferences";

const SHOW_GAMECUBE_KEY = "settings.show-gamecube";

type GameCubeStore = {
  /** The "GameCube games" switch in Settings; off until turned on. */
  showGameCube: boolean;
  setShowGameCube: (show: boolean) => void;
};

const GameCubeContext = createContext<GameCubeStore | null>(null);

/**
 * Kept out of state/app-settings.tsx on purpose: that file is shared with
 * Gen 4 Companion, which has no GameCube games.
 */
export function GameCubeProvider({ children }: { children: ReactNode }) {
  const [showGameCube, setShow] = useState(
    () => readPreference(SHOW_GAMECUBE_KEY) === "true",
  );
  const setShowGameCube = useCallback((show: boolean) => {
    setShow(show);
    writePreference(SHOW_GAMECUBE_KEY, show ? "true" : "false");
  }, []);
  const value = useMemo(
    () => ({ showGameCube, setShowGameCube }),
    [showGameCube, setShowGameCube],
  );
  return <GameCubeContext value={value}>{children}</GameCubeContext>;
}

export function useGameCube(): GameCubeStore {
  const value = use(GameCubeContext);
  if (!value) {
    throw new Error("useGameCube must be used inside <GameCubeProvider>");
  }
  return value;
}
