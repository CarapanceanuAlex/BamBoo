import {
  changedMatches,
  isNewest,
  withLocalMessages,
  withReply,
  withStored,
} from "./matchSync";
import type { Match, Message } from "./types";

const match = (id: string, lastMessageAt?: string): Match => ({
  id,
  pandaId: `panda-${id}`,
  matchedAt: "2026-12-21T10:00:00Z",
  unreadCount: 0,
  ...(lastMessageAt ? { lastMessageAt } : {}),
});

const message = (id: string, status: Message["status"]): Message => ({
  id,
  matchId: "m",
  sender: "me",
  text: id,
  sentAt: "2026-12-21T10:00:00Z",
  read: false,
  status,
});

describe("changedMatches", () => {
  it("returns new matches and those with a newer message, not the rest", () => {
    const known = [match("a", "t1"), match("b", "t1"), match("c")];
    const server = [match("a", "t1"), match("b", "t2"), match("c"), match("d")];
    expect(changedMatches(known, server).map((m) => m.id)).toEqual(["b", "d"]);
  });
});

describe("withLocalMessages", () => {
  it("keeps unsent local messages after the server's, without duplicates", () => {
    const saved = [message("s1", "sent"), message("s2", "sent")];
    const local = [
      message("s1", "sent"),
      message("old", "sent"),
      message("s2", "sending"),
      message("draft", "failed"),
    ];
    expect(withLocalMessages(saved, local).map((m) => m.id)).toEqual([
      "s1",
      "s2",
      "draft",
    ]);
  });
});

const at = (
  id: string,
  second: number,
  sender: Message["sender"],
  status: Message["status"] = "sent",
): Message => ({
  ...message(id, status),
  sender,
  sentAt: `2026-12-21T10:00:0${second}Z`,
});
const ids = (thread: Message[]) => thread.map((m) => m.id);

describe("withStored", () => {
  it("puts a sent message before a reply that arrived ahead of its answer", () => {
    const thread = [at("a", 1, "me"), at("r1", 3, "them")];
    expect(ids(withStored(thread, at("b", 2, "me")))).toEqual(["a", "b", "r1"]);
  });

  it("replaces a copy that a reload already brought", () => {
    const thread = [at("a", 1, "me"), at("draft", 0, "me", "failed")];
    expect(ids(withStored(thread, at("a", 1, "me")))).toEqual(["a", "draft"]);
  });
});

describe("isNewest", () => {
  it("lets a message still sending, but not a failed one, keep the preview", () => {
    const reply = at("r1", 2, "them");
    expect(isNewest([reply, at("b", 3, "me", "sending")], reply)).toBe(false);
    expect(isNewest([reply, at("b", 3, "me", "failed")], reply)).toBe(true);
  });
});

describe("withReply", () => {
  it("keeps both replies in order when the older one arrives last", () => {
    const thread = [at("a", 1, "me"), at("b", 2, "me")];
    const second = withReply(thread, at("r2", 4, "them"));
    expect(ids(withReply(second, at("r1", 3, "them")))).toEqual([
      "a",
      "b",
      "r1",
      "r2",
    ]);
  });

  it("marks only the messages sent before the reply as read", () => {
    const thread = [at("a", 1, "me"), at("b", 3, "me")];
    const next = withReply(thread, at("r1", 2, "them"));
    expect(next.map((m) => [m.id, m.read])).toEqual([
      ["a", true],
      ["r1", false],
      ["b", false],
    ]);
  });

  it("leaves unsent messages after the reply and unread", () => {
    const thread = [at("a", 1, "me"), at("draft", 0, "me", "sending")];
    const next = withReply(thread, at("r1", 2, "them"));
    expect(ids(next)).toEqual(["a", "r1", "draft"]);
    expect(next[2].read).toBe(false);
  });

  it("does not add a reply the thread already has", () => {
    const thread = [at("a", 1, "me"), at("r1", 2, "them")];
    expect(ids(withReply(thread, at("r1", 2, "them")))).toEqual(["a", "r1"]);
  });
});
