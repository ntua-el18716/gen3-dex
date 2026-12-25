import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { readPreference, writePreference } from "@/lib/preferences";
import {
  parseChamber,
  serializeChamber,
  type ChamberState,
} from "@/lib/purify-chamber";

const STORAGE_KEY = "purify-chamber";

type PurifyChamberStore = {
  sets: ChamberState;
  replaceSets: (next: ChamberState) => void;
};

const PurifyChamberContext = createContext<PurifyChamberStore | null>(null);

/** The user's plan for XD's Purify Chamber, saved on every change. */
export function PurifyChamberProvider({ children }: { children: ReactNode }) {
  const [sets, setSets] = useState(() =>
    parseChamber(readPreference(STORAGE_KEY)),
  );
  const replaceSets = useCallback((next: ChamberState) => {
    setSets(next);
    writePreference(STORAGE_KEY, serializeChamber(next));
  }, []);
  const value = useMemo(() => ({ sets, replaceSets }), [sets, replaceSets]);
  return <PurifyChamberContext value={value}>{children}</PurifyChamberContext>;
}

export function usePurifyChamber(): PurifyChamberStore {
  const value = use(PurifyChamberContext);
  if (!value) {
    throw new Error(
      "usePurifyChamber must be used inside <PurifyChamberProvider>",
    );
  }
  return value;
}
