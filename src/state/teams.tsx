import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import type { Game } from "@/db/schema";
import { readPreference, writePreference } from "@/lib/preferences";
import {
  newTeam,
  parseTeams,
  serializeTeams,
  type Team,
  type TeamMember,
  type TeamPurpose,
} from "@/lib/teams";

/**
 * The user's teams, kept on the device. They live in the preferences store
 * (not in gen3.db, which is read-only and replaced by every app update), as
 * one JSON document; lib/teams.ts checks it when loading.
 */
const STORAGE_KEY = "teams";

export type RemovedMemberUndo = {
  teamId: string;
  slot: number;
  member: TeamMember;
  name: string;
};

type TeamsStore = {
  /** Teams in the user's saved order (newest prepended on creation). */
  teams: Team[];
  /** In-memory unsaved draft while creating a new team (never persisted until committed). */
  draft: Team | null;
  /** The real team id created when the most recent draft was committed. */
  committedDraftId: string | null;
  /** Most recently removed Pokémon, available for 1-tap undo. */
  removedMember: RemovedMemberUndo | null;
  /** Starts a fresh in-memory draft team without saving an empty team. */
  startDraft: (game: Game, purpose?: TeamPurpose) => void;
  /** Updates the active in-memory draft team. */
  updateDraft: (change: (team: Team) => Team) => void;
  /** Persists the current draft (optionally with newly picked members) and returns its new id. */
  commitDraft: (overrideMembers?: TeamMember[]) => string | null;
  /** Adds an empty team and returns its id. */
  createTeam: (game: Game, purpose?: TeamPurpose) => string;
  /** Adds finished teams (from an import) and returns their new ids. */
  addTeams: (teams: Omit<Team, "id" | "updatedAt">[]) => string[];
  /** Replaces a team with `change(team)`. */
  updateTeam: (id: string, change: (team: Team) => Team) => void;
  /** Swaps two teams' positions in the saved list. */
  swapTeams: (idA: string, idB: string) => void;
  /** Removes a Pokémon from a team and queues 1-tap undo. */
  removeMember: (teamId: string, slot: number, name: string) => void;
  /** Restores the last removed Pokémon to its original slot. */
  undoRemoveMember: () => void;
  clearRemovedMember: () => void;
  deleteTeam: (id: string) => void;
  replaceTeams: (next: Team[]) => void;
};

const TeamsContext = createContext<TeamsStore | null>(null);

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function TeamsProvider({ children }: { children: ReactNode }) {
  const [teams, setTeams] = useState(() =>
    parseTeams(readPreference(STORAGE_KEY)),
  );
  const teamsRef = useRef(teams);
  const [draft, setDraft] = useState<Team | null>(null);
  const draftRef = useRef<Team | null>(null);
  const [committedDraftId, setCommittedDraftId] = useState<string | null>(null);
  const [removedMember, setRemovedMember] = useState<RemovedMemberUndo | null>(
    null,
  );
  const removedRef = useRef<RemovedMemberUndo | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Saved after every change; the document is small (a few kB).
  useEffect(() => {
    teamsRef.current = teams;
    writePreference(STORAGE_KEY, serializeTeams(teams));
  }, [teams]);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  const startDraft = useCallback((game: Game, purpose?: TeamPurpose) => {
    const next = newTeam("new", Date.now(), game, purpose);
    draftRef.current = next;
    setDraft(next);
    setCommittedDraftId(null);
  }, []);

  const updateDraft = useCallback((change: (team: Team) => Team) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...change(prev), id: "new", updatedAt: Date.now() };
      draftRef.current = next;
      return next;
    });
  }, []);

  const commitDraft = useCallback((overrideMembers?: TeamMember[]) => {
    const current = draftRef.current;
    if (!current) return null;
    const id = newId();
    const finalTeam: Team = {
      ...current,
      id,
      members: overrideMembers ?? current.members,
      updatedAt: Date.now(),
    };
    setTeams((all) => [finalTeam, ...all]);
    draftRef.current = null;
    setDraft(null);
    setCommittedDraftId(id);
    return id;
  }, []);

  const createTeam = useCallback((game: Game, purpose?: TeamPurpose) => {
    const id = newId();
    const team = newTeam(id, Date.now(), game, purpose);
    setTeams((all) => [team, ...all]);
    return id;
  }, []);

  const addTeams = useCallback((incoming: Omit<Team, "id" | "updatedAt">[]) => {
    const now = Date.now();
    // Later teams a millisecond older, so they list in the order given.
    const added = incoming.map((t, i) => ({
      ...t,
      id: newId(),
      updatedAt: now - i,
    }));
    setTeams((all) => [...added, ...all]);
    return added.map((t) => t.id);
  }, []);

  const updateTeam = useCallback((id: string, change: (team: Team) => Team) => {
    const now = Date.now();
    setTeams((all) =>
      all.map((t) => (t.id === id ? { ...change(t), id, updatedAt: now } : t)),
    );
  }, []);

  const swapTeams = useCallback((idA: string, idB: string) => {
    if (idA === idB) return;
    setTeams((all) => {
      const i = all.findIndex((t) => t.id === idA);
      const j = all.findIndex((t) => t.id === idB);
      if (i < 0 || j < 0) return all;
      const next = [...all];
      const temp = next[i]!;
      next[i] = next[j]!;
      next[j] = temp;
      return next;
    });
  }, []);

  const clearRemovedMember = useCallback(() => {
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
    removedRef.current = null;
    setRemovedMember(null);
  }, []);

  const removeMember = useCallback(
    (teamId: string, slot: number, name: string) => {
      const target = teamsRef.current.find((t) => t.id === teamId);
      const found = target?.members[slot];
      if (!found) return;
      setTeams((all) =>
        all.map((t) =>
          t.id === teamId
            ? {
                ...t,
                members: t.members.filter((_, i) => i !== slot),
                updatedAt: Date.now(),
              }
            : t,
        ),
      );
      if (undoTimer.current) clearTimeout(undoTimer.current);
      const nextUndo: RemovedMemberUndo = {
        teamId,
        slot,
        member: found,
        name,
      };
      removedRef.current = nextUndo;
      setRemovedMember(nextUndo);
      undoTimer.current = setTimeout(() => {
        removedRef.current = null;
        setRemovedMember(null);
        undoTimer.current = null;
      }, 6000);
    },
    [],
  );

  const undoRemoveMember = useCallback(() => {
    const prev = removedRef.current;
    if (!prev) return;
    if (undoTimer.current) {
      clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
    removedRef.current = null;
    setRemovedMember(null);
    setTeams((all) =>
      all.map((t) => {
        if (t.id !== prev.teamId) return t;
        const next = [...t.members];
        const at = Math.min(prev.slot, next.length);
        next.splice(at, 0, prev.member);
        return { ...t, members: next, updatedAt: Date.now() };
      }),
    );
  }, []);

  const deleteTeam = useCallback((id: string) => {
    setTeams((all) => all.filter((t) => t.id !== id));
  }, []);

  const replaceTeams = useCallback((next: Team[]) => {
    setTeams(next);
  }, []);

  const value = useMemo(
    () => ({
      teams,
      draft,
      committedDraftId,
      removedMember,
      startDraft,
      updateDraft,
      commitDraft,
      createTeam,
      addTeams,
      updateTeam,
      swapTeams,
      removeMember,
      undoRemoveMember,
      clearRemovedMember,
      deleteTeam,
      replaceTeams,
    }),
    [
      teams,
      draft,
      committedDraftId,
      removedMember,
      startDraft,
      updateDraft,
      commitDraft,
      createTeam,
      addTeams,
      updateTeam,
      swapTeams,
      removeMember,
      undoRemoveMember,
      clearRemovedMember,
      deleteTeam,
      replaceTeams,
    ],
  );
  return <TeamsContext value={value}>{children}</TeamsContext>;
}

export function useTeams(): TeamsStore {
  const value = use(TeamsContext);
  if (!value) throw new Error("useTeams must be used inside <TeamsProvider>");
  return value;
}

/** One team by id (undefined once it's deleted). */
export function useTeam(id: string): Team | undefined {
  return useTeams().teams.find((t) => t.id === id);
}
