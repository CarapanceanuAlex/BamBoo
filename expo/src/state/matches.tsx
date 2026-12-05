import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import * as api from "../api";
import { fetchPandaReply } from "../api/chat";
import { getPandaById } from "../data";
import type { LikeOptions, Match, Message, Report } from "../types";
import { useSession } from "./session";

type MatchesValue = {
  // "loading" until the user's matches and chats arrive from the API.
  status: "loading" | "ready" | "error";
  reload: () => void;
  // Newest first.
  matches: Match[];
  // Matched, unmatched or blocked: pandas Discover should never show again.
  seenPandaIds: Set<string>;
  // Hidden everywhere: Discover, Mood, Matches.
  blockedPandaIds: Set<string>;
  reports: Report[];
  getMatch: (id: string) => Match | undefined;
  // Resolves to the existing match if already matched, or null when the like is not a match.
  addMatch: (pandaId: string, options?: LikeOptions) => Promise<Match | null>;
  removeMatch: (id: string) => void;
  // Removes a match without marking the panda as unmatched, so Discover can show it again.
  undoMatch: (id: string) => void;
  // Removes the match and chat with this panda and hides it everywhere.
  blockPanda: (pandaId: string) => void;
  // Stores the report, then blocks.
  reportPanda: (pandaId: string, reason: string) => void;
  getMessages: (matchId: string) => Message[];
  // Adds a message from "me" (status "sending") and updates the match's last-message preview.
  sendMessage: (matchId: string, text: string) => void;
  // Re-sends a message whose status is "failed".
  retryMessage: (matchId: string, messageId: string) => void;
  // Match ids whose AI panda reply is still pending.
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

// Client cache of the API's matches and chats; local-only extras (blocks, reports) live in memory and reset on reload.
export function MatchesProvider({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  // The key remounts the store, so no state of one user survives into the next (or past a log out).
  return (
    <MatchesStore key={user?.id ?? "signed-out"} userId={user?.id}>
      {children}
    </MatchesStore>
  );
}

function MatchesStore({
  userId,
  children,
}: {
  userId: string | undefined;
  children: React.ReactNode;
}) {
  // The user whose data finished loading (or failed); anything else means loading.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [matches, setMatches] = useState<Match[]>([]);
  const [unmatchedPandaIds, setUnmatchedPandaIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [threads, setThreads] = useState<Record<string, Message[]>>({});
  const [typingMatchIds, setTypingMatchIds] = useState<Set<string>>(new Set());
  const [failedMatchIds, setFailedMatchIds] = useState<Set<string>>(new Set());

  const getMatch = useCallback(
    (id: string) => matches.find((m) => m.id === id),
    [matches],
  );

  // Mirrors state synchronously so back-to-back calls see each other and addMatch returns what is stored.
  const matchesRef = useRef<Match[]>([]);
  const commitMatches = useCallback((next: Match[]) => {
    matchesRef.current = next;
    setMatches(next);
  }, []);

  // Same idea for threads, so a reply request sees the message that was just sent.
  const threadsRef = useRef<Record<string, Message[]>>({});
  const commitThread = useCallback((matchId: string, thread: Message[]) => {
    threadsRef.current = { ...threadsRef.current, [matchId]: thread };
    setThreads(threadsRef.current);
  }, []);
  const getThread = useCallback(
    (matchId: string) => threadsRef.current[matchId] ?? [],
    [],
  );

  // Loads every chat up front so screens read messages synchronously.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    api
      .listMatches()
      .then(async (list) => {
        const lists = await Promise.all(
          list.map((m) => api.listMessages(m.id)),
        );
        if (cancelled) return;
        matchesRef.current = list;
        setMatches(list);
        // A reload must not drop messages still sending or waiting for a retry.
        threadsRef.current = Object.fromEntries(
          list.map((m, i) => [
            m.id,
            [
              ...lists[i],
              ...getThread(m.id).filter(
                (local) =>
                  local.status !== "sent" &&
                  !lists[i].some((saved) => saved.id === local.id),
              ),
            ],
          ]),
        );
        setThreads(threadsRef.current);
        setLoadedFor(userId);
      })
      .catch(() => {
        if (!cancelled) setFailedFor(userId);
      });
    return () => {
      cancelled = true;
      setLoadedFor(null);
      setFailedFor(null);
    };
  }, [userId, reloadKey, getThread]);
  const status: MatchesValue["status"] = !userId
    ? "loading"
    : failedFor === userId
      ? "error"
      : loadedFor === userId
        ? "ready"
        : "loading";
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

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
      // Real users answer for themselves; only AI pandas get a model reply.
      if (!match || getPandaById(match.pandaId)?.kind !== "ai") return;
      const requestId = (latestRequestRef.current[matchId] ?? 0) + 1;
      latestRequestRef.current[matchId] = requestId;
      const isLatest = () => latestRequestRef.current[matchId] === requestId;
      setTypingMatchIds(toggleId(matchId, true));
      setFailedMatchIds(toggleId(matchId, false));
      // Messages that never reached the panda must not shape its reply.
      const delivered = getThread(matchId).filter((m) => m.status === "sent");
      fetchPandaReply(match.pandaId, delivered)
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
              status: "sent",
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

  // Likes still with the API; blocking the panda meanwhile cancels the like.
  const pendingLikesRef = useRef<Record<string, { cancelled: boolean }>>({});

  const addMatch = useCallback(
    async (pandaId: string, options?: LikeOptions) => {
      const existing = matchesRef.current.find((m) => m.pandaId === pandaId);
      if (existing) return existing;
      const pending = { cancelled: false };
      pendingLikesRef.current[pandaId] = pending;
      let created: Match | null;
      try {
        created = await api.likeProfile(pandaId, options);
      } finally {
        if (pendingLikesRef.current[pandaId] === pending) {
          delete pendingLikesRef.current[pandaId];
        }
      }
      if (!created) return null;
      if (pending.cancelled) {
        // Blocked while the like was in flight: undo it on the API, best effort.
        api.deleteMatch(created.id).catch(() => {});
        return null;
      }
      // A double swipe resolves to the same match; keep one copy.
      const stored = matchesRef.current.find((m) => m.id === created.id);
      if (stored) return stored;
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
      // Read before the thread is removed, so a rollback restores the chat.
      const thread = threadsRef.current[id];
      const { [id]: _dropped, ...rest } = threadsRef.current;
      threadsRef.current = rest;
      setThreads(rest);
      api.deleteMatch(id).catch(() => {
        // The API still has the match, so put it back rather than show a stale list.
        if (matchesRef.current.some((m) => m.id === id)) return;
        commitMatches([removed, ...matchesRef.current]);
        if (thread) commitThread(id, thread);
      });
      return removed;
    },
    [commitMatches, commitThread],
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
      const pending = pendingLikesRef.current[pandaId];
      if (pending) pending.cancelled = true;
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
    (matchId: string) => threads[matchId] ?? [],
    [threads],
  );

  const setMessageStatus = useCallback(
    (matchId: string, messageId: string, next: Message["status"]) =>
      commitThread(
        matchId,
        getThread(matchId).map((m) =>
          m.id === messageId ? { ...m, status: next } : m,
        ),
      ),
    [commitThread, getThread],
  );

  const deliver = useCallback(
    async (matchId: string, localId: string, text: string) => {
      try {
        // The local id doubles as the clientId, so a retry is deduped by the API.
        const saved = await api.sendMessage(matchId, text, localId);
        // The match may have been removed while the message was on its way.
        if (!matchesRef.current.some((m) => m.id === matchId)) return;
        commitThread(
          matchId,
          getThread(matchId)
            // A reload may already have brought the saved copy.
            .filter((m) => m.id !== saved.id)
            .map((m) => (m.id === localId ? { ...saved, read: m.read } : m)),
        );
        requestReply(matchId);
      } catch {
        if (matchesRef.current.some((m) => m.id === matchId)) {
          setMessageStatus(matchId, localId, "failed");
        }
      }
    },
    [commitThread, getThread, requestReply, setMessageStatus],
  );

  const clientSeqRef = useRef(0);

  const sendMessage = useCallback(
    (matchId: string, text: string) => {
      const now = new Date().toISOString();
      const thread = getThread(matchId);
      const localId = `local-${now}-${clientSeqRef.current++}`;
      commitThread(matchId, [
        ...thread,
        {
          id: localId,
          matchId,
          sender: "me",
          text,
          sentAt: now,
          read: false,
          status: "sending",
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
      void deliver(matchId, localId, text);
    },
    [commitMatches, commitThread, deliver, getThread],
  );

  const retryMessage = useCallback(
    (matchId: string, messageId: string) => {
      const message = getThread(matchId).find((m) => m.id === messageId);
      if (!message || message.status !== "failed") return;
      setMessageStatus(matchId, messageId, "sending");
      void deliver(matchId, messageId, message.text);
    },
    [deliver, getThread, setMessageStatus],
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
      status,
      reload,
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
      retryMessage,
      typingMatchIds,
      replyFailed,
      retryReply: requestReply,
      setOpenChat,
      clearOpenChat,
    }),
    [
      status,
      reload,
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
      retryMessage,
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
