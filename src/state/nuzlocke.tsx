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
import {
  createRun,
  evolveEncounter,
  inductHallOfFame,
  MAX_MILESTONES,
  moveEncounterPlacement,
  parseNuzlockeState,
  removeEncounter,
  serializeNuzlockeState,
  swapEncounterPlacement,
  upsertEncounter,
  type EncounterPlacement,
  type NuzlockeEncounter,
  type NuzlockeRules,
  type NuzlockeRun,
  type NuzlockeState,
} from "@/lib/nuzlocke";
import { readPreference, writePreference } from "@/lib/preferences";

const STORAGE_KEY = "nuzlocke-runs";

type NuzlockeStore = {
  state: NuzlockeState;
  runs: NuzlockeRun[];
  activeRun: NuzlockeRun | null;
  selectRun: (id: string) => void;
  startRun: (name: string, game: Game, rules: NuzlockeRules) => NuzlockeRun;
  deleteRun: (id: string) => void;
  updateRunRules: (id: string, rules: NuzlockeRules) => void;
  setBadges: (id: string, badges: number) => void;
  saveEncounter: (
    runId: string,
    encounter: Omit<NuzlockeEncounter, "metAt">,
  ) => void;
  clearEncounter: (runId: string, locationId: number) => void;
  moveEncounter: (
    runId: string,
    locationId: number,
    placement: EncounterPlacement,
    causeOfDeath?: string,
  ) => void;
  swapEncounters: (
    runId: string,
    toPartyLocationId: number,
    toBoxLocationId: number,
  ) => void;
  evolveMon: (runId: string, locationId: number, nextPokemonId: number) => void;
  inductRun: (runId: string) => void;
  replaceState: (next: NuzlockeState) => void;
};

const NuzlockeContext = createContext<NuzlockeStore | null>(null);

export function NuzlockeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<NuzlockeState>(() =>
    parseNuzlockeState(readPreference(STORAGE_KEY)),
  );

  useEffect(() => {
    writePreference(STORAGE_KEY, serializeNuzlockeState(state));
  }, [state]);

  const updateRun = useCallback(
    (id: string, fn: (run: NuzlockeRun) => NuzlockeRun) => {
      setState((s) => ({
        ...s,
        runs: s.runs.map((r) => (r.id === id ? fn(r) : r)),
      }));
    },
    [],
  );

  const selectRun = useCallback((id: string) => {
    setState((s) => ({ ...s, activeRunId: id }));
  }, []);

  const startRun = useCallback(
    (name: string, game: Game, rules: NuzlockeRules) => {
      const run = createRun(name, game, rules);
      setState((s) => ({
        runs: [run, ...s.runs],
        activeRunId: run.id,
      }));
      return run;
    },
    [],
  );

  const deleteRun = useCallback((id: string) => {
    setState((s) => {
      const runs = s.runs.filter((r) => r.id !== id);
      const activeRunId =
        s.activeRunId === id ? (runs[0]?.id ?? null) : s.activeRunId;
      return { runs, activeRunId };
    });
  }, []);

  const updateRunRules = useCallback(
    (id: string, rules: NuzlockeRules) => {
      updateRun(id, (r) => ({ ...r, rules: { ...rules } }));
    },
    [updateRun],
  );

  const setBadges = useCallback(
    (id: string, badges: number) => {
      const clamped = Math.max(0, Math.min(MAX_MILESTONES, badges));
      updateRun(id, (r) => ({ ...r, badges: clamped }));
    },
    [updateRun],
  );

  const saveEncounter = useCallback(
    (runId: string, encounter: Omit<NuzlockeEncounter, "metAt">) => {
      updateRun(runId, (r) => upsertEncounter(r, encounter));
    },
    [updateRun],
  );

  const clearEncounter = useCallback(
    (runId: string, locationId: number) => {
      updateRun(runId, (r) => removeEncounter(r, locationId));
    },
    [updateRun],
  );

  const moveEncounter = useCallback(
    (
      runId: string,
      locationId: number,
      placement: EncounterPlacement,
      causeOfDeath?: string,
    ) => {
      updateRun(runId, (r) =>
        moveEncounterPlacement(r, locationId, placement, causeOfDeath),
      );
    },
    [updateRun],
  );

  const swapEncounters = useCallback(
    (runId: string, toPartyLocationId: number, toBoxLocationId: number) => {
      updateRun(runId, (r) =>
        swapEncounterPlacement(r, toPartyLocationId, toBoxLocationId),
      );
    },
    [updateRun],
  );

  const evolveMon = useCallback(
    (runId: string, locationId: number, nextPokemonId: number) => {
      updateRun(runId, (r) => evolveEncounter(r, locationId, nextPokemonId));
    },
    [updateRun],
  );

  const inductRun = useCallback(
    (runId: string) => {
      updateRun(runId, (r) => inductHallOfFame(r));
    },
    [updateRun],
  );

  const replaceState = useCallback((next: NuzlockeState) => {
    setState(next);
  }, []);

  const activeRun = useMemo(
    () => state.runs.find((r) => r.id === state.activeRunId) ?? null,
    [state.runs, state.activeRunId],
  );

  const value = useMemo<NuzlockeStore>(
    () => ({
      state,
      runs: state.runs,
      activeRun,
      selectRun,
      startRun,
      deleteRun,
      updateRunRules,
      setBadges,
      saveEncounter,
      clearEncounter,
      moveEncounter,
      swapEncounters,
      evolveMon,
      inductRun,
      replaceState,
    }),
    [
      state,
      activeRun,
      selectRun,
      startRun,
      deleteRun,
      updateRunRules,
      setBadges,
      saveEncounter,
      clearEncounter,
      moveEncounter,
      swapEncounters,
      evolveMon,
      inductRun,
      replaceState,
    ],
  );

  return <NuzlockeContext value={value}>{children}</NuzlockeContext>;
}

export function useNuzlocke(): NuzlockeStore {
  const value = use(NuzlockeContext);
  if (!value) {
    throw new Error("useNuzlocke must be used inside <NuzlockeProvider>");
  }
  return value;
}
