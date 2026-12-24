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
import { standInsToTokens } from "../emojis";
import type { CommentDraft, FailedComment } from "../commentDrafts";
import { toSentGif } from "../gifsKlipy";
import { LikeTaps, withLike } from "../likeTaps";
import { threadParentId } from "../moodThreads";
import { getPandaById } from "../data";
import { isOwnAuthor, isOwnPost, OWN_ID } from "../moodPosts";
import type {
  ChatPhoto,
  MoodComment,
  MoodPost,
  Panda,
  PaidTier,
} from "../types";
import { useMatches } from "./matches";
import { useSession } from "./session";
import { useSubscription } from "./subscription";
import { useWallet } from "./wallet";

export type NewPost = {
  photo: ChatPhoto;
  caption: string;
  coinPrice?: number;
  requiredTier?: PaidTier;
};

type MoodValue = {
  status: "loading" | "ready" | "error";
  reload: () => void;
  // Newest first, blocked pandas' posts left out.
  posts: MoodPost[];
  getPost: (id: string) => MoodPost | undefined;
  // Show at once and roll back when the api fails.
  likePost: (id: string) => void;
  // Spends the coin price; rejects with the ApiError (e.g. "Not enough coins.").
  unlockPost: (id: string) => Promise<void>;
  // Null until loaded; newest first, blocked pandas' comments left out.
  commentsFor: (postId: string) => MoodComment[] | null;
  // Loads a post's comments, or quietly re-reads them; always rejects with the api error when the call fails, even if some are cached.
  loadComments: (postId: string) => Promise<void>;
  // Appears at once. Never rejects: a failed one is taken back and waits in failedComments. A gift leaves the wallet
  // (re-read afterwards).
  addComment: (
    postId: string,
    draft: CommentDraft,
    clientId: string,
  ) => Promise<void>;
  // Oldest first; they wait until the comment box has taken them back.
  failedComments: (postId: string) => FailedComment[];
  takeFailedComment: (postId: string, failed: FailedComment) => void;
  likeComment: (postId: string, commentId: string) => void;
  // Publishes a post of mine; it becomes the first page. Rejects with the ApiError.
  createPost: (input: NewPost) => Promise<void>;
  // Counts up with every post created, so the feed knows to scroll to the top.
  createdCount: number;
  // Disappears at once; comes back (and rejects with the ApiError) when the api refuses.
  deletePost: (id: string) => Promise<void>;
};

const MoodContext = createContext<MoodValue | null>(null);

// Per-user cache of the Bamboon feed, remounted when the user changes.
export function MoodProvider({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  return (
    <MoodStore key={user?.id ?? "signed-out"} userId={user?.id}>
      {children}
    </MoodStore>
  );
}

let localCounter = 0;
// A fresh id for one send; a retry of the same draft reuses it.
export const newClientId = () => `${Date.now()}-${++localCounter}`;
const LOCAL_PREFIX = "local-";
// A comment still being sent has no id on the server yet: it can be neither liked nor replied to.
export const isLocalComment = (c: Pick<MoodComment, "id">) =>
  c.id.startsWith(LOCAL_PREFIX);

function MoodStore({
  userId,
  children,
}: {
  userId: string | undefined;
  children: React.ReactNode;
}) {
  const { blockedPandaIds } = useMatches();
  const { getApiAccessToken } = useSession();
  const { tier } = useSubscription();
  const { refresh: refreshWallet } = useWallet();
  const [rawPosts, setRawPosts] = useState<MoodPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [rawComments, setComments] = useState<Record<string, MoodComment[]>>(
    {},
  );

  // Mutable, never rendered: made once per user.
  const [postTaps] = useState(() => new LikeTaps());
  const [commentTaps] = useState(() => new LikeTaps());

  // A plan change opens or closes locked posts, so the posts are read again; the latest answer wins.
  const latest = useRef(0);
  // Blocking a panda hides their comments, so the posts' counts are read again too.
  const blockedKey = [...blockedPandaIds].sort().join(",");
  useEffect(() => {
    if (!userId) return;
    const request = ++latest.current;
    const read = postTaps.startRead();
    getApiAccessToken()
      .then(api.listMoodPosts)
      .then(
        (next) =>
          request === latest.current &&
          setRawPosts(next.map((post) => postTaps.shown(read, post))),
      )
      .catch(() => request === latest.current && setFailed(true));
  }, [userId, tier, reloadKey, blockedKey, postTaps, getApiAccessToken]);

  const reload = useCallback(() => {
    setFailed(false);
    setReloadKey((key) => key + 1);
  }, []);

  const posts = useMemo(
    () => (rawPosts ?? []).filter((p) => !blockedPandaIds.has(p.pandaId)),
    [rawPosts, blockedPandaIds],
  );
  const comments = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(rawComments).map(([postId, list]) => [
          postId,
          list.filter((c) => !blockedPandaIds.has(c.authorId)),
        ]),
      ),
    [rawComments, blockedPandaIds],
  );

  const patchPost = useCallback(
    (id: string, patch: (post: MoodPost) => MoodPost) =>
      setRawPosts(
        (list) => list?.map((p) => (p.id === id ? patch(p) : p)) ?? list,
      ),
    [],
  );

  const likePost = useCallback(
    (id: string) => {
      const post = rawPosts?.find((p) => p.id === id);
      if (!post) return;
      const liked = !post.likedByMe;
      const set = (on: boolean) => patchPost(id, (p) => withLike(p, on));
      set(liked);
      void postTaps
        .save(id, liked, async () =>
          api.setMoodPostLiked(id, liked, await getApiAccessToken()),
        )
        .then((back) => back !== null && set(back));
    },
    [rawPosts, patchPost, postTaps, getApiAccessToken],
  );

  const unlockPost = useCallback(
    async (id: string) => {
      await api.unlockMoodPost(id, await getApiAccessToken());
      // The coins left the wallet; the post now opens.
      void refreshWallet();
      reload();
    },
    [refreshWallet, reload, getApiAccessToken],
  );

  // The newest read of each post's comments; older answers are dropped.
  const latestCommentRead = useRef<Record<string, number>>({});
  const loadComments = useCallback(
    async (postId: string) => {
      const read = commentTaps.startRead();
      latestCommentRead.current[postId] = read;
      const answer = await api.listMoodComments(
        postId,
        await getApiAccessToken(),
      );
      if (latestCommentRead.current[postId] !== read) return;
      const list = answer.map((c) => commentTaps.shown(read, c));
      // This load may have started before one of my comments was sent or saved: keep mine that the list lacks, so none vanishes.
      setComments((all) => {
        const ids = new Set(list.map((c) => c.id));
        const mine = (all[postId] ?? []).filter(
          (c) => isOwnAuthor(c.authorId) && !ids.has(c.id),
        );
        return { ...all, [postId]: [...mine, ...list] };
      });
    },
    [commentTaps, getApiAccessToken],
  );

  const commentsFor = useCallback(
    (postId: string) => comments[postId] ?? null,
    [comments],
  );

  const [failedDrafts, setFailedDrafts] = useState<
    Record<string, FailedComment[]>
  >({});
  const failedComments = useCallback(
    (postId: string) => failedDrafts[postId] ?? [],
    [failedDrafts],
  );
  const takeFailedComment = useCallback(
    (postId: string, failed: FailedComment) =>
      setFailedDrafts((all) => ({
        ...all,
        [postId]: (all[postId] ?? []).filter((f) => f !== failed),
      })),
    [],
  );

  const addComment = useCallback(
    async (postId: string, draft: CommentDraft, clientId: string) => {
      const { gift, replyingTo } = draft;
      // The input holds Unicode stand-ins for custom emoji; the comment stores :name: tokens.
      const text = standInsToTokens(draft.text.trim());
      const gif = draft.gif ? toSentGif(draft.gif) : undefined;
      const local: MoodComment = {
        id: `${LOCAL_PREFIX}${clientId}`,
        postId,
        authorId: OWN_ID,
        text,
        ...(gif ? { gif } : {}),
        ...(gift ? { gift } : {}),
        ...(replyingTo
          ? {
              parentId: threadParentId(replyingTo),
              replyToAuthorId: replyingTo.authorId,
            }
          : {}),
        createdAt: new Date().toISOString(),
        likeCount: 0,
        likedByMe: false,
      };
      const bump = (by: number) =>
        patchPost(postId, (p) => ({ ...p, commentCount: p.commentCount + by }));
      setComments((all) => ({
        ...all,
        [postId]: [local, ...(all[postId] ?? [])],
      }));
      bump(1);
      try {
        const saved = await api.addMoodComment(
          postId,
          {
            text,
            gif,
            gift: gift ?? undefined,
            replyTo: replyingTo?.id,
            clientId,
          },
          await getApiAccessToken(),
        );
        setComments((all) => ({
          ...all,
          // A load that finished first may already hold the saved comment.
          [postId]: (all[postId] ?? []).some((c) => c.id === saved.id)
            ? (all[postId] ?? []).filter((c) => c.id !== local.id)
            : (all[postId] ?? []).map((c) => (c.id === local.id ? saved : c)),
        }));
        // The server answered with an earlier send of this gift: what was changed since is not posted, so it comes back.
        if (
          gift &&
          (saved.text !== text ||
            saved.gif?.url !== gif?.url ||
            saved.replyToAuthorId !== replyingTo?.authorId)
        ) {
          setFailedDrafts((all) => ({
            ...all,
            [postId]: [
              ...(all[postId] ?? []),
              {
                draft: { ...draft, gift: null },
                clientId: newClientId(),
                message: "Your earlier comment with this gift was posted.",
              },
            ],
          }));
        }
      } catch (error) {
        setComments((all) => ({
          ...all,
          [postId]: (all[postId] ?? []).filter((c) => c.id !== local.id),
        }));
        bump(-1);
        const message = api.userMessage(
          error,
          "Could not post your comment. Try again.",
        );
        setFailedDrafts((all) => ({
          ...all,
          [postId]: [...(all[postId] ?? []), { draft, clientId, message }],
        }));
      } finally {
        // The api took the gift from the wallet (or refused it for a short one): show the real count.
        if (gift) void refreshWallet();
      }
    },
    [patchPost, refreshWallet, getApiAccessToken],
  );

  const [createdCount, setCreatedCount] = useState(0);
  const createPost = useCallback(
    async (input: NewPost) => {
      const token = await getApiAccessToken();
      let created: MoodPost;
      try {
        created = await api.createMoodPost(input, token);
      } catch (error) {
        if (api.isRefused(error)) throw error;
        // shortcut: the server has no clientId for posts, so only the user can tell; add one to rule out doubles.
        reload();
        throw new api.ApiError(
          "Your post could not be confirmed. It may already be in Bamboon. Check there before you post again.",
        );
      }
      // Without a loaded feed (still loading, or failed) it is read again instead, so a failure stays visible as one.
      if (rawPosts) setRawPosts((list) => [created, ...(list ?? [])]);
      else reload();
      setCreatedCount((n) => n + 1);
    },
    [rawPosts, reload, getApiAccessToken],
  );

  const deletePost = useCallback(
    async (id: string) => {
      const index = rawPosts?.findIndex((p) => p.id === id) ?? -1;
      const removed = rawPosts?.[index];
      setRawPosts((list) => list?.filter((p) => p.id !== id) ?? list);
      try {
        await api.deleteMoodPost(id, await getApiAccessToken());
        setComments(({ [id]: _gone, ...rest }) => rest);
      } catch (error) {
        if (removed) {
          setRawPosts((list) => {
            // A reload may already have brought it back.
            if (list?.some((p) => p.id === id)) return list;
            const next = [...(list ?? [])];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          });
        }
        throw error;
      }
    },
    [rawPosts, getApiAccessToken],
  );

  const likeComment = useCallback(
    (postId: string, commentId: string) => {
      const comment = rawComments[postId]?.find((c) => c.id === commentId);
      // A comment still being sent has no id on the server yet.
      if (!comment || isLocalComment(comment)) return;
      const liked = !comment.likedByMe;
      const set = (on: boolean) =>
        setComments((all) => ({
          ...all,
          [postId]: (all[postId] ?? []).map((c) =>
            c.id === commentId ? withLike(c, on) : c,
          ),
        }));
      set(liked);
      void commentTaps
        .save(commentId, liked, async () =>
          api.setMoodCommentLiked(commentId, liked, await getApiAccessToken()),
        )
        .then((back) => back !== null && set(back));
    },
    [rawComments, commentTaps, getApiAccessToken],
  );

  const value = useMemo<MoodValue>(
    () => ({
      status: rawPosts ? "ready" : failed ? "error" : "loading",
      reload,
      posts,
      getPost: (id) => posts.find((p) => p.id === id),
      likePost,
      unlockPost,
      commentsFor,
      loadComments,
      addComment,
      failedComments,
      takeFailedComment,
      likeComment,
      createPost,
      createdCount,
      deletePost,
    }),
    [
      rawPosts,
      failed,
      reload,
      posts,
      likePost,
      unlockPost,
      commentsFor,
      loadComments,
      addComment,
      failedComments,
      takeFailedComment,
      likeComment,
      createPost,
      createdCount,
      deletePost,
    ],
  );

  return <MoodContext value={value}>{children}</MoodContext>;
}

export function useMood(): MoodValue {
  const value = useContext(MoodContext);
  if (!value) throw new Error("useMood must be used inside MoodProvider");
  return value;
}

// Who made a post, shaped like a panda for the avatar and name: you for your own post (your profile photo, name and plan).
export function usePostCreator(
  post: MoodPost | undefined,
): (Pick<Panda, "name" | "photos" | "tier"> & { mine: boolean }) | undefined {
  const { user } = useSession();
  const { tier } = useSubscription();
  if (!post) return undefined;
  if (isOwnPost(post)) {
    return {
      mine: true,
      name: user?.profile?.name ?? "You",
      photos: user?.profile?.photos ?? [],
      tier: tier === "free" ? undefined : tier,
    };
  }
  const panda = getPandaById(post.pandaId);
  return panda
    ? { mine: false, name: panda.name, photos: panda.photos, tier: panda.tier }
    : undefined;
}
