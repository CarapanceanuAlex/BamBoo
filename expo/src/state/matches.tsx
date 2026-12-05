import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

import { fetchPandaReply } from "../api/chat";
import { getMessagesForMatch, initialMatches } from "../data";
import type { Match, Message, Report } from "../types";

type MatchesValue = {
  // Newest first.
  matches: Match[];
  // Matched, unmatched or blocked: pandas Discover should never show again.
  seenPandaIds: Set<string>;
  // Hidden everywhere: Discover, Mood, Matches.
  blockedPandaIds: Set<string>;
  reports: Report[];
  getMatch: (id: string) => Match | undefined;
  // Returns the existing match if this panda is already matched.
  addMatch: (pandaId: string, options?: { superLike?: boolean }) => Match;
  removeMatch: (id: string) => void;
  // Removes a match without marking the panda as unmatched, so Discover can show it again.
  undoMatch: (id: string) => void;
  // Removes the match and chat with this panda and hides it everywhere.
  blockPanda: (pandaId: string) => void;
  // Stores the report, then blocks.
  reportPanda: (pandaId: string, reason: string) => void;
  getMessages: (matchId: string) => Message[];
  // Adds a message from "me" and updates the match's last-message preview.
  sendMessage: (matchId: string, text: string) => void;
  // Match ids whose panda reply is still pending.
  typingMatchIds: Set<string>;
  // True when the last reply request for this match failed.
  replyFailed: (matchId: string) => boolean;
  retryReply: (matchId: string) => void;
  // The chat on screen: its replies stay read, and opening it clears the badge.
  setOpenChat: (matchId: string) => void;
  // Clears only if this chat is still the open one, so a late cleanup can't wipe a newer chat.
  clearOpenChat: (matchId: string) => void;
};

const MatchesContext = createContext<MatchesValue | null>(null);

// Local stand-in for the backend: matches and messages live in memory and reset on reload.
export function MatchesProvider({ children }: { children: React.ReactNode }) {
  const [matches, setMatches] = useState<Match[]>(initialMatches);
  const [unmatchedPandaIds, setUnmatchedPandaIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  // Only chats that were changed; the rest still come from mock data.
  const [sentMessages, setSentMessages] = useState<Record<string, Message[]>>(
    {},
  );
  const [typingMatchIds, setTypingMatchIds] = useState<Set<string>>(new Set());
  const [failedMatchIds, setFailedMatchIds] = useState<Set<string>>(new Set());

  const getMatch = useCallback(
    (id: string) => matches.find((m) => m.id === id),
    [matches],
  );

  // Mirrors state synchronously so back-to-back calls see each other and addMatch returns what is stored.
  const matchesRef = useRef<Match[]>(initialMatches);
  const commitMatches = useCallback((next: Match[]) => {
    matchesRef.current = next;
    setMatches(next);
  }, []);

  // Same idea for threads, so a reply request sees the message that was just sent.
  const sentMessagesRef = useRef<Record<string, Message[]>>({});
  const commitThread = useCallback((matchId: string, thread: Message[]) => {
    sentMessagesRef.current = { ...sentMessagesRef.current, [matchId]: thread };
    setSentMessages(sentMessagesRef.current);
  }, []);
  const getThread = useCallback(
    (matchId: string) =>
      sentMessagesRef.current[matchId] ?? getMessagesForMatch(matchId),
    [],
  );

  const openChatRef = useRef<string | null>(null);

  // Latest request id per match: it always sees the whole thread, so older in-flight replies are dropped.
  const latestRequestRef = useRef<Record<string, number>>({});
  const toggleId = (id: string, on: boolean) => (prev: Set<string>) => {
    const next = new Set(prev);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };

  const requestReply = useCallback(
    (matchId: string) => {
      const match = matchesRef.current.find((m) => m.id === matchId);
      if (!match) return;
      const requestId = (latestRequestRef.current[matchId] ?? 0) + 1;
      latestRequestRef.current[matchId] = requestId;
      const isLatest = () => latestRequestRef.current[matchId] === requestId;
      setTypingMatchIds(toggleId(matchId, true));
      setFailedMatchIds(toggleId(matchId, false));
      fetchPandaReply(match.pandaId, getThread(matchId))
        .then((text) => {
          // Dropped if superseded, or if the match was removed while the reply was on its way.
          if (!isLatest()) return;
          if (!matchesRef.current.some((m) => m.id === matchId)) return;
          const now = new Date().toISOString();
          // A reply means the panda read everything sent before it.
          const thread = getThread(matchId).map((m) =>
            m.sender === "me" && !m.read ? { ...m, read: true } : m,
          );
          commitThread(matchId, [
            ...thread,
            {
              id: `local-${now}-${thread.length}`,
              matchId,
              sender: match.pandaId,
              text,
              sentAt: now,
              read: false,
            },
          ]);
          commitMatches(
            matchesRef.current.map((m) =>
              m.id === matchId
                ? {
                    ...m,
                    lastMessage: text,
                    lastMessageAt: now,
                    // Unread unless the user is looking at this chat right now.
                    unreadCount:
                      openChatRef.current === matchId ? 0 : m.unreadCount + 1,
                  }
                : m,
            ),
          );
        })
        .catch(() => {
          if (isLatest()) setFailedMatchIds(toggleId(matchId, true));
        })
        .finally(() => {
          if (isLatest()) setTypingMatchIds(toggleId(matchId, false));
        });
    },
    [commitMatches, commitThread, getThread],
  );

  const addMatch = useCallback(
    (pandaId: string, options?: { superLike?: boolean }) => {
      const existing = matchesRef.current.find((m) => m.pandaId === pandaId);
      if (existing) return existing;
      const created: Match = {
        id: `match-${pandaId}-${Date.now()}`,
        pandaId,
        matchedAt: new Date().toISOString(),
        unreadCount: 0,
        ...(options?.superLike ? { superLike: true } : {}),
      };
      commitMatches([created, ...matchesRef.current]);
      return created;
    },
    [commitMatches],
  );

  // Drops the match and its chat; callers decide whether the panda counts as seen.
  const dropMatch = useCallback(
    (id: string) => {
      const removed = matchesRef.current.find((m) => m.id === id);
      if (!removed) return undefined;
      commitMatches(matchesRef.current.filter((m) => m.id !== id));
      const { [id]: _dropped, ...rest } = sentMessagesRef.current;
      sentMessagesRef.current = rest;
      setSentMessages(rest);
      return removed;
    },
    [commitMatches],
  );

  const removeMatch = useCallback(
    (id: string) => {
      const removed = dropMatch(id);
      if (removed) setUnmatchedPandaIds((prev) => [...prev, removed.pandaId]);
    },
    [dropMatch],
  );

  const blockPanda = useCallback(
    (pandaId: string) => {
      const match = matchesRef.current.find((m) => m.pandaId === pandaId);
      if (match) dropMatch(match.id);
      setBlockedIds((prev) =>
        prev.includes(pandaId) ? prev : [...prev, pandaId],
      );
    },
    [dropMatch],
  );

  const reportPanda = useCallback(
    (pandaId: string, reason: string) => {
      setReports((prev) => [
        ...prev,
        { pandaId, reason, reportedAt: new Date().toISOString() },
      ]);
      blockPanda(pandaId);
    },
    [blockPanda],
  );

  const getMessages = useCallback(
    (matchId: string) => sentMessages[matchId] ?? getMessagesForMatch(matchId),
    [sentMessages],
  );

  const sendMessage = useCallback(
    (matchId: string, text: string) => {
      const now = new Date().toISOString();
      const thread = getThread(matchId);
      commitThread(matchId, [
        ...thread,
        {
          id: `local-${now}-${thread.length}`,
          matchId,
          sender: "me",
          text,
          sentAt: now,
          read: false,
        },
      ]);
      commitMatches(
        matchesRef.current.map((m) =>
          m.id === matchId
            ? // Replying means the panda's messages were read.
              { ...m, lastMessage: text, lastMessageAt: now, unreadCount: 0 }
            : m,
        ),
      );
      requestReply(matchId);
    },
    [commitMatches, commitThread, getThread, requestReply],
  );

  const setOpenChat = useCallback(
    (matchId: string) => {
      openChatRef.current = matchId;
      const opened = matchesRef.current.find((m) => m.id === matchId);
      if (opened && opened.unreadCount > 0) {
        commitMatches(
          matchesRef.current.map((m) =>
            m.id === matchId ? { ...m, unreadCount: 0 } : m,
          ),
        );
      }
    },
    [commitMatches],
  );

  const clearOpenChat = useCallback((matchId: string) => {
    if (openChatRef.current === matchId) openChatRef.current = null;
  }, []);

  const replyFailed = useCallback(
    (matchId: string) => failedMatchIds.has(matchId),
    [failedMatchIds],
  );

  const value = useMemo(
    () => ({
      matches,
      seenPandaIds: new Set([
        ...matches.map((m) => m.pandaId),
        ...unmatchedPandaIds,
        ...blockedIds,
      ]),
      blockedPandaIds: new Set(blockedIds),
      reports,
      getMatch,
      addMatch,
      removeMatch,
      undoMatch: dropMatch,
      blockPanda,
      reportPanda,
      getMessages,
      sendMessage,
      typingMatchIds,
      replyFailed,
      retryReply: requestReply,
      setOpenChat,
      clearOpenChat,
    }),
    [
      matches,
      unmatchedPandaIds,
      blockedIds,
      reports,
      getMatch,
      addMatch,
      removeMatch,
      dropMatch,
      blockPanda,
      reportPanda,
      getMessages,
      sendMessage,
      typingMatchIds,
      replyFailed,
      requestReply,
      setOpenChat,
      clearOpenChat,
    ],
  );

  return <MatchesContext value={value}>{children}</MatchesContext>;
}

export function useMatches(): MatchesValue {
  const value = useContext(MatchesContext);
  if (!value) throw new Error("useMatches must be used inside MatchesProvider");
  return value;
}
