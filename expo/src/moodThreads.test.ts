import {
  authorName,
  buildThreads,
  threadParentId,
  threadRows,
  toggleLabel,
} from "./moodThreads";
import { rememberPandas } from "./data";
import type { MoodComment, Panda } from "./types";

const c = (id: string, createdAt: string, parentId?: string): MoodComment => ({
  id,
  postId: "p",
  authorId: "x",
  text: id,
  createdAt,
  likeCount: 0,
  likedByMe: false,
  ...(parentId ? { parentId } : {}),
});

// Newest first, as the api sends them.
const list = [
  c("b", "2026-01-03T00:00:00Z"),
  c("r2", "2026-01-03T01:00:00Z", "a"),
  c("r1", "2026-01-02T01:00:00Z", "a"),
  c("a", "2026-01-02T00:00:00Z"),
  c("orphan", "2026-01-01T00:00:00Z", "gone"),
];

describe("buildThreads", () => {
  it("keeps top-level order and puts replies oldest first", () => {
    const threads = buildThreads(list);
    expect(threads.map((t) => t.comment.id)).toEqual(["b", "a"]);
    expect(threads[1].replies.map((r) => r.id)).toEqual(["r1", "r2"]);
  });
  it("drops replies whose parent is missing", () => {
    const ids = buildThreads(list).flatMap((t) => t.replies.map((r) => r.id));
    expect(ids).not.toContain("orphan");
  });
});

describe("threadParentId", () => {
  it("attaches a reply to its top-level parent", () => {
    expect(threadParentId({ id: "a" })).toBe("a");
    expect(threadParentId({ id: "r1", parentId: "a" })).toBe("a");
  });
});

describe("threadRows", () => {
  it("collapses replies behind a toggle", () => {
    const rows = threadRows(buildThreads(list), new Set());
    expect(
      rows.map((r) => (r.kind === "toggle" ? "toggle" : r.comment.id)),
    ).toEqual(["b", "a", "toggle"]);
  });
  it("shows the replies of an expanded thread", () => {
    const rows = threadRows(buildThreads(list), new Set(["a"]));
    expect(
      rows.map((r) => (r.kind === "toggle" ? "toggle" : r.comment.id)),
    ).toEqual(["b", "a", "toggle", "r1", "r2"]);
  });
});

describe("toggleLabel", () => {
  it("reads naturally", () => {
    expect(toggleLabel(1, false)).toBe("View 1 reply");
    expect(toggleLabel(3, false)).toBe("View 3 replies");
    expect(toggleLabel(3, true)).toBe("Hide replies");
  });
});

describe("authorName", () => {
  it("says you for yourself and the name for a panda", () => {
    expect(authorName("me")).toBe("you");
    expect(authorName("me", true)).toBe("You");
    rememberPandas([{ id: "p1", name: "Mei" } as Panda]);
    expect(authorName("p1")).toBe("Mei");
    expect(authorName("nobody")).toBe("someone");
  });
});
