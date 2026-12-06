import { getPandaById } from "./data";
import type { MoodComment } from "./types";

export type Thread = { comment: MoodComment; replies: MoodComment[] };

// Comments as threads: top-level comments keep the order they come in (newest first); replies sit under their parent, oldest
// first, one level deep. A reply whose parent is missing (hidden, blocked) is left out.
export function buildThreads(comments: MoodComment[]): Thread[] {
  const replies = new Map<string, MoodComment[]>();
  for (const c of comments) {
    if (!c.parentId) continue;
    replies.set(c.parentId, [...(replies.get(c.parentId) ?? []), c]);
  }
  return comments
    .filter((c) => !c.parentId)
    .map((comment) => ({
      comment,
      replies: (replies.get(comment.id) ?? [])
        .slice()
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    }));
}

// Replies are one level deep: replying to a reply attaches to the top-level comment above it.
export const threadParentId = (tapped: Pick<MoodComment, "id" | "parentId">) =>
  tapped.parentId ?? tapped.id;

export type ThreadRow =
  | { kind: "comment"; comment: MoodComment; reply: boolean }
  | { kind: "toggle"; parentId: string; count: number; open: boolean };

// The list the sheet shows: each thread's replies stay behind a "View N replies" row until its parent id is in `expanded`.
export function threadRows(
  threads: Thread[],
  expanded: ReadonlySet<string>,
): ThreadRow[] {
  return threads.flatMap(({ comment, replies }) => {
    const rows: ThreadRow[] = [{ kind: "comment", comment, reply: false }];
    if (replies.length === 0) return rows;
    const open = expanded.has(comment.id);
    rows.push({
      kind: "toggle",
      parentId: comment.id,
      count: replies.length,
      open,
    });
    if (open) {
      for (const reply of replies) {
        rows.push({ kind: "comment", comment: reply, reply: true });
      }
    }
    return rows;
  });
}

export const toggleLabel = (count: number, open: boolean) =>
  open ? "Hide replies" : `View ${count} ${count === 1 ? "reply" : "replies"}`;

// Who a comment is by, as a name: "you" for yourself (`capital` for the start of a sentence or a row name), else the panda's name.
export function authorName(authorId: string, capital = false): string {
  if (authorId === "me") return capital ? "You" : "you";
  return getPandaById(authorId)?.name ?? "someone";
}
