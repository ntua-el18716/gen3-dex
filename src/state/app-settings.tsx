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

type AppSettingsStore = {
  showNuzlockeTab: boolean;
  setShowNuzlockeTab: (show: boolean) => void;
};

const AppSettingsContext = createContext<AppSettingsStore | null>(null);

function readInitialShowNuzlocke(): boolean {
  const saved = readPreference(SHOW_NUZLOCKE_KEY);
  return saved === null ? true : saved === "true";
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [showNuzlockeTab, setShowState] = useState<boolean>(
    readInitialShowNuzlocke,
  );

  const setShowNuzlockeTab = useCallback((show: boolean) => {
    setShowState(show);
    writePreference(SHOW_NUZLOCKE_KEY, show ? "true" : "false");
  }, []);

  const value = useMemo(
    () => ({ showNuzlockeTab, setShowNuzlockeTab }),
    [showNuzlockeTab, setShowNuzlockeTab],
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
