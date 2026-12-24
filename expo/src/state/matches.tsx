import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";

import * as api from "../api";
import { messagePreview } from "../chatPhotos";
import { getPandaById } from "../data";
import {
  changedMatches,
  isNewest,
  withLocalMessages,
  withReply,
  withStored,
} from "../matchSync";
import type {
  LikeOptions,
  Match,
  Message,
  MessageExtras,
  Report,
} from "../types";
import { useSession } from "./session";
import { useWallet } from "./wallet";

type MatchesValue = {
  // "loading" until the user's matches and chats arrive from the API.
  status: "loading" | "ready" | "error";
  reload: () => void;
  // Newest first.
  matches: Match[];
  // Matched, unmatched or blocked: pandas Discover should never show again.
  seenPandaIds: Set<string>;
  // Hidden everywhere: Discover, Bamboon, Matches.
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
  // Stores the report, then blocks. A failed block or report restores the panda and match and sets safetyError.
  reportPanda: (
    pandaId: string,
    reason: string,
    details?: string,
  ) => Promise<void>;
  // Pandas passed this session; Discover hides them.
  passedPandaIds: string[];
  passPanda: (pandaId: string) => Promise<void>;
  unpassPanda: (pandaId: string) => void;
  resetPassed: () => void;
  // Set when a block or report failed; screens show it until dismissed.
  safetyError: string | null;
  dismissSafetyError: () => void;
  // Lets a blocked panda show in Discover again; the old match and chat stay deleted. Rejects if the API fails.
  unblockPanda: (pandaId: string) => Promise<void>;
  getMessages: (matchId: string) => Message[];
  // Adds a message from "me" (status "sending") and updates the match's last-message preview.
  sendMessage: (matchId: string, text: string, extras?: MessageExtras) => void;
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
  // The chat on screen right now, or null; read it when an event arrives (notifications stay quiet for it).
  getOpenChatId: () => string | null;
};

const MatchesContext = createContext<MatchesValue | null>(null);

const SYNC_MS = 10_000;

// Client cache of the API's matches, chats and blocks; reports are kept in memory only and reset on reload.
export function MatchesProvider({ children }: { children: React.ReactNode }) {
  const { user, getApiAccessToken } = useSession();
  // The key remounts the store, so no state of one user survives into the next (or past a log out).
  return (
    <MatchesStore
      key={user?.id ?? "signed-out"}
      userId={user?.id}
      getApiAccessToken={getApiAccessToken}
    >
      {children}
    </MatchesStore>
  );
}

function MatchesStore({
  userId,
  getApiAccessToken,
  children,
}: {
  userId: string | undefined;
  getApiAccessToken: () => Promise<string | undefined>;
  children: React.ReactNode;
}) {
  const { refresh: refreshWallet } = useWallet();
  // The user whose data finished loading (or failed); anything else means loading.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [matches, setMatches] = useState<Match[]>([]);
  const [unmatchedPandaIds, setUnmatchedPandaIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  // Passes last for this session only; unblocking a panda clears its pass.
  const [passedPandaIds, setPassedPandaIds] = useState<string[]>([]);
  const [safetyError, setSafetyError] = useState<string | null>(null);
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
  // When this device last changed matches or threads itself; a sync read from before that is stale.
  const localEditAt = useRef(0);
  const commitMatches = useCallback((next: Match[]) => {
    localEditAt.current = Date.now();
    matchesRef.current = next;
    setMatches(next);
  }, []);

  // Same idea for threads, so a reply request sees the message that was just sent.
  const threadsRef = useRef<Record<string, Message[]>>({});
  const commitThread = useCallback((matchId: string, thread: Message[]) => {
    localEditAt.current = Date.now();
    threadsRef.current = { ...threadsRef.current, [matchId]: thread };
    setThreads(threadsRef.current);
  }, []);
  const getThread = useCallback(
    (matchId: string) => threadsRef.current[matchId] ?? [],
    [],
  );
  const withLocal = useCallback(
    (matchId: string, saved: Message[]) =>
      withLocalMessages(saved, getThread(matchId)),
    [getThread],
  );

  // Loads every chat up front so screens read messages synchronously.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    Promise.all([
      getApiAccessToken().then(api.listMatches),
      getApiAccessToken().then(api.listBlocks),
    ])
      .then(async ([list, blocks]) => {
        const lists = await Promise.all(
          list.map((m) =>
            getApiAccessToken().then((token) => api.listMessages(m.id, token)),
          ),
        );
        if (cancelled) return;
        matchesRef.current = list;
        setMatches(list);
        setBlockedIds(blocks.map((b) => b.pandaId));
        // A reload must not drop messages still sending or waiting for a retry.
        threadsRef.current = Object.fromEntries(
          list.map((m, i) => [m.id, withLocal(m.id, lists[i])]),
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
  }, [userId, reloadKey, withLocal, getApiAccessToken]);
  const status: MatchesValue["status"] = !userId
    ? "loading"
    : failedFor === userId
      ? "error"
      : loadedFor === userId
        ? "ready"
        : "loading";
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const openChatRef = useRef<string | null>(null);

  // Matches the other side made, their messages and unmatches only reach this device by asking again.
  // shortcut: polls every 10s and reloads a whole chat when its last message changed, use a websocket if chats get long.
  useEffect(() => {
    if (!userId || loadedFor !== userId) return;
    let busy = false;
    const sync = async () => {
      if (
        busy ||
        (Platform.OS !== "web" && AppState.currentState !== "active")
      ) {
        return;
      }
      busy = true;
      const startedAt = Date.now();
      try {
        const token = await getApiAccessToken();
        const list = await api.listMatches(token);
        const changed = changedMatches(matchesRef.current, list);
        const threads = await Promise.all(
          changed.map((m) => api.listMessages(m.id, token)),
        );
        // A like, send or unmatch on this device raced the read: the next round catches up.
        if (localEditAt.current > startedAt) return;
        changed.forEach((m, i) =>
          commitThread(m.id, withLocal(m.id, threads[i])),
        );
        const open = openChatRef.current;
        commitMatches(
          list.map((m) => (m.id === open ? { ...m, unreadCount: 0 } : m)),
        );
        if (open && changed.some((m) => m.id === open)) {
          await api.markMatchRead(open, token);
        }
      } catch {
        // Quiet: the next round tries again.
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(() => void sync(), SYNC_MS);
    return () => clearInterval(timer);
  }, [
    userId,
    loadedFor,
    getApiAccessToken,
    commitMatches,
    commitThread,
    withLocal,
  ]);

  const markRead = useCallback(
    (matchId: string) => {
      getApiAccessToken()
        .then((token) => api.markMatchRead(matchId, token))
        .catch((error) => console.warn("Could not mark chat read", error));
    },
    [getApiAccessToken],
  );

  // Latest request id per match: only that one drives the typing and failed states.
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
      // The server answers the latest message and stores the reply.
      getApiAccessToken()
        .then((token) => api.requestBotReply(matchId, token))
        .then((reply) => {
          // The match may have been removed while the reply was on its way.
          if (!matchesRef.current.some((m) => m.id === matchId)) return;
          const before = getThread(matchId);
          const thread = withReply(before, reply);
          if (thread === before) return;
          commitThread(matchId, thread);
          // Read on screen: without this the server still counts it, and the badge returns with the next sync.
          if (openChatRef.current === matchId) markRead(matchId);
          // An older reply arriving late must not replace a newer preview.
          const newest = isNewest(thread, reply);
          commitMatches(
            matchesRef.current.map((m) =>
              m.id === matchId
                ? {
                    ...m,
                    ...(newest
                      ? { lastMessage: reply.text, lastMessageAt: reply.sentAt }
                      : {}),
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
    [commitMatches, commitThread, getThread, getApiAccessToken, markRead],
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
        created = await api.likeProfile(
          pandaId,
          options,
          await getApiAccessToken(),
        );
      } finally {
        if (pendingLikesRef.current[pandaId] === pending) {
          delete pendingLikesRef.current[pandaId];
        }
      }
      if (!created) return null;
      if (pending.cancelled) {
        // Blocked while the like was in flight: undo it on the API, best effort.
        getApiAccessToken()
          .then((token) => api.deleteMatch(created.id, token))
          .catch(() => {});
        return null;
      }
      // A double swipe resolves to the same match; keep one copy.
      const stored = matchesRef.current.find((m) => m.id === created.id);
      if (stored) return stored;
      commitMatches([created, ...matchesRef.current]);
      return created;
    },
    [commitMatches, getApiAccessToken],
  );

  // Removes the match and its chat from the cache only; the caller owns the API call and any rollback.
  const detachMatch = useCallback(
    (id: string) => {
      const removed = matchesRef.current.find((m) => m.id === id);
      if (!removed) return undefined;
      commitMatches(matchesRef.current.filter((m) => m.id !== id));
      // Read before the thread is removed, so a rollback restores the chat.
      const thread = threadsRef.current[id];
      const { [id]: _dropped, ...rest } = threadsRef.current;
      threadsRef.current = rest;
      setThreads(rest);
      return { match: removed, thread };
    },
    [commitMatches],
  );

  const restoreMatch = useCallback(
    (detached: { match: Match; thread: Message[] | undefined }) => {
      if (matchesRef.current.some((m) => m.id === detached.match.id)) return;
      commitMatches([detached.match, ...matchesRef.current]);
      if (detached.thread) commitThread(detached.match.id, detached.thread);
    },
    [commitMatches, commitThread],
  );

  // Drops the match and its chat; callers decide whether the panda counts as seen.
  const dropMatch = useCallback(
    (id: string) => {
      const detached = detachMatch(id);
      if (!detached) return undefined;
      // The API still has the match, so put it back rather than show a stale list.
      getApiAccessToken()
        .then((token) => api.deleteMatch(id, token))
        .catch(() => restoreMatch(detached));
      return detached.match;
    },
    [detachMatch, getApiAccessToken, restoreMatch],
  );

  // Undo: the api's undoSwipe already dropped the match, so only the cache changes (a DELETE would be an unmatch).
  const undoMatch = detachMatch;

  const removeMatch = useCallback(
    (id: string) => {
      const removed = dropMatch(id);
      if (removed) setUnmatchedPandaIds((prev) => [...prev, removed.pandaId]);
    },
    [dropMatch],
  );

  // Latest block or unblock per panda: a failing block must not undo a newer unblock.
  const blockSeqRef = useRef<Record<string, number>>({});

  const unhidePanda = useCallback(
    (pandaId: string) =>
      setBlockedIds((prev) => prev.filter((id) => id !== pandaId)),
    [],
  );

  // Hides the panda and drops the match at once, then runs `send`; if it fails everything is restored and safetyError is set.
  const hidePanda = useCallback(
    (pandaId: string, send: () => Promise<void>, undoExtra?: () => void) => {
      const match = matchesRef.current.find((m) => m.pandaId === pandaId);
      // The block call deletes the match on the server, so only the cache changes here.
      const detached = match ? detachMatch(match.id) : undefined;
      const pending = pendingLikesRef.current[pandaId];
      if (pending) pending.cancelled = true;
      const seq = (blockSeqRef.current[pandaId] =
        (blockSeqRef.current[pandaId] ?? 0) + 1);
      setBlockedIds((prev) =>
        prev.includes(pandaId) ? prev : [...prev, pandaId],
      );
      send().catch(() => {
        if (blockSeqRef.current[pandaId] !== seq) return;
        unhidePanda(pandaId);
        if (detached) restoreMatch(detached);
        undoExtra?.();
        setSafetyError("Could not block or report. Nothing was changed.");
      });
    },
    [detachMatch, restoreMatch, unhidePanda],
  );

  const blockPanda = useCallback(
    (pandaId: string) =>
      hidePanda(pandaId, async () =>
        api.blockPanda(pandaId, await getApiAccessToken()),
      ),
    [hidePanda, getApiAccessToken],
  );

  const reportPanda = useCallback(
    (pandaId: string, reason: string, details?: string) => {
      const report = {
        pandaId,
        reason,
        ...(details ? { details } : {}),
        reportedAt: new Date().toISOString(),
      };
      setReports((prev) => [...prev, report]);
      // Rejects with the api error after the rollback, so the report screen can show it and stay.
      return new Promise<void>((resolve, reject) =>
        hidePanda(
          pandaId,
          async () => {
            try {
              await api.reportPanda(
                pandaId,
                reason,
                details,
                await getApiAccessToken(),
              );
              resolve();
            } catch (e) {
              reject(e);
              throw e;
            }
          },
          () => setReports((prev) => prev.filter((r) => r !== report)),
        ),
      );
    },
    [hidePanda, getApiAccessToken],
  );

  // Back in Discover: off the blocked, unmatched and passed lists. The old match and chat stay deleted.
  const unblockPanda = useCallback(
    async (pandaId: string) => {
      await api.unblockPanda(pandaId, await getApiAccessToken());
      blockSeqRef.current[pandaId] = (blockSeqRef.current[pandaId] ?? 0) + 1;
      unhidePanda(pandaId);
      setUnmatchedPandaIds((prev) => prev.filter((id) => id !== pandaId));
      setPassedPandaIds((prev) => prev.filter((id) => id !== pandaId));
    },
    [unhidePanda, getApiAccessToken],
  );

  const passPanda = useCallback(
    async (pandaId: string) => {
      setPassedPandaIds((prev) =>
        prev.includes(pandaId) ? prev : [...prev, pandaId],
      );
      try {
        await api.passProfile(pandaId, await getApiAccessToken());
      } catch (error) {
        setPassedPandaIds((prev) => prev.filter((id) => id !== pandaId));
        throw error;
      }
    },
    [getApiAccessToken],
  );
  const unpassPanda = useCallback(
    (pandaId: string) =>
      setPassedPandaIds((prev) => prev.filter((id) => id !== pandaId)),
    [],
  );
  const resetPassed = useCallback(() => setPassedPandaIds([]), []);
  const dismissSafetyError = useCallback(() => setSafetyError(null), []);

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
    async (
      matchId: string,
      localId: string,
      text: string,
      extras: MessageExtras,
    ) => {
      const { gift } = extras;
      try {
        // The local id doubles as the clientId, so a retry is deduped by the API.
        const saved = await api.sendMessage(
          matchId,
          text,
          localId,
          extras,
          await getApiAccessToken(),
        );
        // The api deducted the gift from the wallet; re-read the counts.
        if (gift) void refreshWallet();
        // The match may have been removed while the message was on its way.
        if (!matchesRef.current.some((m) => m.id === matchId)) return;
        commitThread(
          matchId,
          withStored(
            getThread(matchId).filter((m) => m.id !== localId),
            saved,
          ),
        );
        requestReply(matchId);
      } catch {
        // A gift refused for an empty wallet shows the real count; Retry works once the user has more.
        if (gift) void refreshWallet();
        if (matchesRef.current.some((m) => m.id === matchId)) {
          setMessageStatus(matchId, localId, "failed");
        }
      }
    },
    [
      commitThread,
      getApiAccessToken,
      getThread,
      refreshWallet,
      requestReply,
      setMessageStatus,
    ],
  );

  const clientSeqRef = useRef(0);

  const sendMessage = useCallback(
    (matchId: string, text: string, extras: MessageExtras = {}) => {
      const { photos, gift, gif } = extras;
      const now = new Date().toISOString();
      const thread = getThread(matchId);
      const preview = messagePreview(text, photos?.length ?? 0, gift, gif);
      const localId = `local-${now}-${clientSeqRef.current++}`;
      commitThread(matchId, [
        ...thread,
        {
          id: localId,
          matchId,
          sender: "me",
          text,
          ...(photos?.length ? { photos } : {}),
          ...(gift ? { gift } : {}),
          ...(gif ? { gif } : {}),
          sentAt: now,
          read: false,
          status: "sending",
        },
      ]);
      commitMatches(
        matchesRef.current.map((m) =>
          m.id === matchId
            ? // Replying means the panda's messages were read.
              { ...m, lastMessage: preview, lastMessageAt: now, unreadCount: 0 }
            : m,
        ),
      );
      void deliver(matchId, localId, text, extras);
    },
    [commitMatches, commitThread, deliver, getThread],
  );

  const retryMessage = useCallback(
    (matchId: string, messageId: string) => {
      const message = getThread(matchId).find((m) => m.id === messageId);
      if (!message || message.status !== "failed") return;
      setMessageStatus(matchId, messageId, "sending");
      void deliver(matchId, messageId, message.text, {
        photos: message.photos,
        gift: message.gift,
        gif: message.gif,
      });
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
      markRead(matchId);
    },
    [commitMatches, markRead],
  );

  const clearOpenChat = useCallback((matchId: string) => {
    if (openChatRef.current === matchId) openChatRef.current = null;
  }, []);

  const getOpenChatId = useCallback(() => openChatRef.current, []);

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
      passedPandaIds,
      passPanda,
      unpassPanda,
      resetPassed,
      safetyError,
      dismissSafetyError,
      reports,
      getMatch,
      addMatch,
      removeMatch,
      undoMatch,
      blockPanda,
      reportPanda,
      unblockPanda,
      getMessages,
      sendMessage,
      retryMessage,
      typingMatchIds,
      replyFailed,
      retryReply: requestReply,
      setOpenChat,
      clearOpenChat,
      getOpenChatId,
    }),
    [
      status,
      reload,
      matches,
      unmatchedPandaIds,
      blockedIds,
      passedPandaIds,
      passPanda,
      unpassPanda,
      resetPassed,
      safetyError,
      dismissSafetyError,
      reports,
      getMatch,
      addMatch,
      removeMatch,
      undoMatch,
      blockPanda,
      reportPanda,
      unblockPanda,
      getMessages,
      sendMessage,
      retryMessage,
      typingMatchIds,
      replyFailed,
      requestReply,
      setOpenChat,
      clearOpenChat,
      getOpenChatId,
    ],
  );

  return <MatchesContext value={value}>{children}</MatchesContext>;
}

export function useMatches(): MatchesValue {
  const value = useContext(MatchesContext);
  if (!value) throw new Error("useMatches must be used inside MatchesProvider");
  return value;
}
