import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { readPreference, writePreference } from "@/lib/preferences";

const SHOW_NUZLOCKE_KEY = "settings.show-nuzlocke-tab";
const SHOW_BREEDING_KEY = "settings.show-breeding-tab";

type AppSettingsStore = {
  showNuzlockeTab: boolean;
  setShowNuzlockeTab: (show: boolean) => void;
  showBreedingTab: boolean;
  setShowBreedingTab: (show: boolean) => void;
};

const AppSettingsContext = createContext<AppSettingsStore | null>(null);

function readBoolPref(key: string, fallback: boolean): boolean {
  const saved = readPreference(key);
  return saved === null ? fallback : saved === "true";
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [showNuzlockeTab, setShowNuzlockeState] = useState<boolean>(() =>
    readBoolPref(SHOW_NUZLOCKE_KEY, true),
  );
  const [showBreedingTab, setShowBreedingState] = useState<boolean>(() =>
    readBoolPref(SHOW_BREEDING_KEY, true),
  );

  const setShowNuzlockeTab = useCallback((show: boolean) => {
    setShowNuzlockeState(show);
    writePreference(SHOW_NUZLOCKE_KEY, show ? "true" : "false");
  }, []);

  const setShowBreedingTab = useCallback((show: boolean) => {
    setShowBreedingState(show);
    writePreference(SHOW_BREEDING_KEY, show ? "true" : "false");
  }, []);

  const value = useMemo(
    () => ({
      showNuzlockeTab,
      setShowNuzlockeTab,
      showBreedingTab,
      setShowBreedingTab,
    }),
    [showNuzlockeTab, setShowNuzlockeTab, showBreedingTab, setShowBreedingTab],
  );

  return <AppSettingsContext value={value}>{children}</AppSettingsContext>;
}

export function useAppSettings(): AppSettingsStore {
  const value = use(AppSettingsContext);
  if (!value) {
    throw new Error("useAppSettings must be used inside <AppSettingsProvider>");
  }
  return value;
}
