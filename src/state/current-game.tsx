import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { GAMES, type Game } from "@/db/schema";
import { readPreference, writePreference } from "@/lib/preferences";

const STORAGE_KEY = "current-game";

function isGame(value: string | null): value is Game {
  return value !== null && (GAMES as readonly string[]).includes(value);
}

type CurrentGame = { game: Game; setGame: (game: Game) => void };

const CurrentGameContext = createContext<CurrentGame | null>(null);

/** The game the user is looking at; persisted across launches. */
export function CurrentGameProvider({ children }: { children: ReactNode }) {
  const [game, setGameState] = useState<Game>(() => {
    const saved = readPreference(STORAGE_KEY);
    return isGame(saved) ? saved : "emerald";
  });
  const setGame = useCallback((next: Game) => {
    setGameState(next);
    writePreference(STORAGE_KEY, next);
  }, []);
  const value = useMemo(() => ({ game, setGame }), [game, setGame]);
  return <CurrentGameContext value={value}>{children}</CurrentGameContext>;
}

export function useCurrentGame(): CurrentGame {
  const value = use(CurrentGameContext);
  if (!value) {
    throw new Error("useCurrentGame must be used inside <CurrentGameProvider>");
  }
  return value;
}
