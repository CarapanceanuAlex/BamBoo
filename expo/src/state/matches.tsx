import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import { initialMatches } from "../data";
import type { Match } from "../types";

type MatchesValue = {
  // Newest first.
  matches: Match[];
  matchedPandaIds: Set<string>;
  getMatch: (id: string) => Match | undefined;
  // Returns the existing match if this panda is already matched.
  addMatch: (pandaId: string) => Match;
  removeMatch: (id: string) => void;
};

const MatchesContext = createContext<MatchesValue | null>(null);

// Local stand-in for the backend: matches live in memory and reset on reload.
export function MatchesProvider({ children }: { children: React.ReactNode }) {
  const [matches, setMatches] = useState<Match[]>(initialMatches);

  const getMatch = useCallback(
    (id: string) => matches.find((m) => m.id === id),
    [matches],
  );

  // Mirrors state synchronously so back-to-back calls see each other and addMatch returns what is stored.
  const matchesRef = useRef<Match[]>(initialMatches);

  const addMatch = useCallback((pandaId: string) => {
    const existing = matchesRef.current.find((m) => m.pandaId === pandaId);
    if (existing) return existing;
    const created: Match = {
      id: `match-${pandaId}-${Date.now()}`,
      pandaId,
      matchedAt: new Date().toISOString(),
      unreadCount: 0,
    };
    matchesRef.current = [created, ...matchesRef.current];
    setMatches(matchesRef.current);
    return created;
  }, []);

  const removeMatch = useCallback((id: string) => {
    matchesRef.current = matchesRef.current.filter((m) => m.id !== id);
    setMatches(matchesRef.current);
  }, []);

  const value = useMemo(
    () => ({
      matches,
      matchedPandaIds: new Set(matches.map((m) => m.pandaId)),
      getMatch,
      addMatch,
      removeMatch,
    }),
    [matches, getMatch, addMatch, removeMatch],
  );

  return <MatchesContext value={value}>{children}</MatchesContext>;
}

export function useMatches(): MatchesValue {
  const value = useContext(MatchesContext);
  if (!value) throw new Error("useMatches must be used inside MatchesProvider");
  return value;
}
