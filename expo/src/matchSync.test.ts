import { changedMatches, withLocalMessages } from "./matchSync";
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
