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
const SHOW_OAK_KEY = "settings.show-oak-tab";
const LIST_LAYOUT_KEY = "listLayout";

/** Where the sprite sits on the Pokédex list cards (both designs were liked). */
export const LIST_LAYOUTS = ["sprite-right", "sprite-left"] as const;
export type ListLayout = (typeof LIST_LAYOUTS)[number];

type AppSettingsStore = {
  showNuzlockeTab: boolean;
  setShowNuzlockeTab: (show: boolean) => void;
  showBreedingTab: boolean;
  setShowBreedingTab: (show: boolean) => void;
  showOakTab: boolean;
  setShowOakTab: (show: boolean) => void;
  listLayout: ListLayout;
  setListLayout: (next: ListLayout) => void;
};

const AppSettingsContext = createContext<AppSettingsStore | null>(null);

function readBoolPref(key: string, fallback: boolean): boolean {
  const saved = readPreference(key);
  return saved === null ? fallback : saved === "true";
}

function readListLayout(): ListLayout {
  const saved = readPreference(LIST_LAYOUT_KEY);
  return LIST_LAYOUTS.find((l) => l === saved) ?? "sprite-right";
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [showNuzlockeTab, setShowNuzlockeState] = useState<boolean>(() =>
    readBoolPref(SHOW_NUZLOCKE_KEY, true),
  );
  const [showBreedingTab, setShowBreedingState] = useState<boolean>(() =>
    readBoolPref(SHOW_BREEDING_KEY, true),
  );
  const [showOakTab, setShowOakState] = useState<boolean>(() =>
    readBoolPref(SHOW_OAK_KEY, false),
  );
  const [listLayout, setListLayoutState] = useState<ListLayout>(readListLayout);

  const setShowNuzlockeTab = useCallback((show: boolean) => {
    setShowNuzlockeState(show);
    writePreference(SHOW_NUZLOCKE_KEY, show ? "true" : "false");
  }, []);

  const setShowBreedingTab = useCallback((show: boolean) => {
    setShowBreedingState(show);
    writePreference(SHOW_BREEDING_KEY, show ? "true" : "false");
  }, []);

  const setShowOakTab = useCallback((show: boolean) => {
    setShowOakState(show);
    writePreference(SHOW_OAK_KEY, show ? "true" : "false");
  }, []);

  const setListLayout = useCallback((next: ListLayout) => {
    setListLayoutState(next);
    writePreference(LIST_LAYOUT_KEY, next);
  }, []);

  const value = useMemo(
    () => ({
      showNuzlockeTab,
      setShowNuzlockeTab,
      showBreedingTab,
      setShowBreedingTab,
      showOakTab,
      setShowOakTab,
      listLayout,
      setListLayout,
    }),
    [
      showNuzlockeTab,
      setShowNuzlockeTab,
      showBreedingTab,
      setShowBreedingTab,
      showOakTab,
      setShowOakTab,
      listLayout,
      setListLayout,
    ],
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
