import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import type { FrontierFacility } from "@/db/schema";
import {
  nextSymbolTier,
  parseFrontierSymbols,
  serializeFrontierSymbols,
  type FrontierSymbolsState,
  type SymbolTier,
} from "@/lib/frontier-symbols";
import { readPreference, writePreference } from "@/lib/preferences";

const STORAGE_KEY = "frontier-symbols";

type FrontierSymbolsStore = {
  symbols: FrontierSymbolsState;
  tierOf: (facility: FrontierFacility) => SymbolTier;
  cycleSymbol: (facility: FrontierFacility) => void;
  setSymbol: (facility: FrontierFacility, tier: SymbolTier) => void;
  replaceSymbols: (next: FrontierSymbolsState) => void;
};

const FrontierSymbolsContext = createContext<FrontierSymbolsStore | null>(null);

export function FrontierSymbolsProvider({ children }: { children: ReactNode }) {
  const [symbols, setSymbols] = useState<FrontierSymbolsState>(() =>
    parseFrontierSymbols(readPreference(STORAGE_KEY)),
  );

  useEffect(() => {
    writePreference(STORAGE_KEY, serializeFrontierSymbols(symbols));
  }, [symbols]);

  const cycleSymbol = useCallback((facility: FrontierFacility) => {
    setSymbols((prev) => ({
      ...prev,
      [facility]: nextSymbolTier(prev[facility]),
    }));
  }, []);

  const setSymbol = useCallback(
    (facility: FrontierFacility, tier: SymbolTier) => {
      setSymbols((prev) => ({ ...prev, [facility]: tier }));
    },
    [],
  );

  const replaceSymbols = useCallback((next: FrontierSymbolsState) => {
    setSymbols(next);
  }, []);

  const value = useMemo<FrontierSymbolsStore>(
    () => ({
      symbols,
      tierOf: (facility) => symbols[facility],
      cycleSymbol,
      setSymbol,
      replaceSymbols,
    }),
    [symbols, cycleSymbol, setSymbol, replaceSymbols],
  );

  return (
    <FrontierSymbolsContext value={value}>{children}</FrontierSymbolsContext>
  );
}

export function useFrontierSymbols(): FrontierSymbolsStore {
  const value = use(FrontierSymbolsContext);
  if (!value) {
    throw new Error(
      "useFrontierSymbols must be used inside <FrontierSymbolsProvider>",
    );
  }
  return value;
}
