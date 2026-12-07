import {
  canSeeWhoLiked,
  groupEarnings,
  notificationText,
  notificationUrl,
  previewOf,
  shouldNotify,
} from "./notifications";
import type { AppNotification, NotificationSettings } from "./types";

const on: NotificationSettings = {
  newMatches: true,
  messages: true,
  superLikes: true,
  earnings: true,
};
const event = (over: Partial<AppNotification>): AppNotification => ({
  id: "n-1",
  kind: "match",
  createdAt: "2026-01-01T00:00:00.000Z",
  ...over,
});
const mei = { name: "Mei" };

describe("notificationText", () => {
  it("writes the match", () => {
    expect(notificationText(event({}), mei, true)).toEqual({
      title: "It's a match! 🐼",
      body: "Mei likes you too. Say hi before the bamboo runs out!",
    });
  });

  it("shows the name and preview for a message", () => {
    expect(
      notificationText(event({ kind: "message", preview: "hi" }), mei, true),
    ).toEqual({ title: "Mei", body: "hi" });
  });

  it("names one unlock, or counts grouped ones", () => {
    const one = event({ kind: "earnings", coins: 12 });
    expect(notificationText(one, mei, true)).toEqual({
      title: "+12 coins! 🪙",
      body: "Mei unlocked your post.",
    });
    const many = event({ kind: "earnings", coins: 36, count: 3 });
    expect(notificationText(many, undefined, true).body).toBe(
      "3 pandas unlocked your posts.",
    );
  });

  it("names the super-liker only when the plan can see who liked", () => {
    const n = event({ kind: "superLike" });
    expect(notificationText(n, mei, true).title).toBe("Mei super-liked you ⭐");
    const hidden = notificationText(n, mei, false);
    expect(hidden.title).toBe("Someone super-liked you ⭐");
    expect(JSON.stringify(hidden)).not.toContain("Mei");
  });
});

describe("previewOf", () => {
  it("reads custom emoji out and keeps photo and GIF previews", () => {
    expect(previewOf("hello :angry:", 0)).toContain("angry emoji");
    expect(previewOf("", 2)).toBe("📷 2 photos");
  });
});

describe("notificationUrl", () => {
  it("opens the chat, earnings, or the likes page by plan", () => {
    expect(notificationUrl(event({ matchId: "m1" }), true)).toBe("/chat/m1");
    expect(
      notificationUrl(event({ kind: "message", matchId: "m2" }), true),
    ).toBe("/chat/m2");
    expect(notificationUrl(event({ kind: "earnings" }), true)).toBe(
      "/earnings",
    );
    expect(notificationUrl(event({ kind: "superLike" }), true)).toBe("/likes");
    expect(notificationUrl(event({ kind: "superLike" }), false)).toBe(
      "/paywall?perk=whoLikedYou",
    );
  });
});

describe("canSeeWhoLiked", () => {
  const now = new Date("2026-01-01T12:00:00Z");
  it("is true for paid plans or an active flute", () => {
    expect(canSeeWhoLiked("free", null, now)).toBe(false);
    expect(canSeeWhoLiked("plus", null, now)).toBe(true);
    expect(canSeeWhoLiked("free", "2026-01-01T13:00:00Z", now)).toBe(true);
    expect(canSeeWhoLiked("free", "2026-01-01T11:00:00Z", now)).toBe(false);
  });
});

describe("shouldNotify", () => {
  it("lets everything through when all toggles are on", () => {
    for (const kind of ["match", "message", "earnings", "superLike"] as const) {
      expect(shouldNotify(event({ kind }), on, null)).toBe(true);
    }
  });

  it("is silenced by its own toggle only", () => {
    expect(shouldNotify(event({}), { ...on, newMatches: false }, null)).toBe(
      false,
    );
    expect(
      shouldNotify(
        event({ kind: "message" }),
        { ...on, messages: false },
        null,
      ),
    ).toBe(false);
    expect(
      shouldNotify(
        event({ kind: "superLike" }),
        { ...on, superLikes: false },
        null,
      ),
    ).toBe(false);
    expect(
      shouldNotify(
        event({ kind: "earnings" }),
        { ...on, earnings: false },
        null,
      ),
    ).toBe(false);
    expect(
      shouldNotify(
        event({}),
        { ...on, earnings: false, messages: false },
        null,
      ),
    ).toBe(true);
  });

  it("never notifies for the chat that is open", () => {
    const n = event({ kind: "message", matchId: "m1" });
    expect(shouldNotify(n, on, "m1")).toBe(false);
    expect(shouldNotify(n, on, "m2")).toBe(true);
  });

  it("never notifies for a blocked panda", () => {
    const n = event({ pandaId: "p1" });
    expect(shouldNotify(n, on, null, new Set(["p1"]))).toBe(false);
  });
});

describe("groupEarnings", () => {
  it("merges earnings into one and leaves the rest", () => {
    const events = [
      event({ id: "a", kind: "earnings", coins: 12, pandaId: "p1" }),
      event({ id: "b", kind: "match" }),
      event({ id: "c", kind: "earnings", coins: 24, count: 2 }),
    ];
    const grouped = groupEarnings(events);
    expect(grouped).toHaveLength(2);
    expect(grouped[0].id).toBe("b");
    expect(grouped[1]).toMatchObject({
      id: "c",
      kind: "earnings",
      coins: 36,
      count: 3,
    });
    expect(grouped[1].pandaId).toBeUndefined();
  });

  it("returns a single earnings event untouched", () => {
    const events = [event({ kind: "earnings", coins: 12 })];
    expect(groupEarnings(events)).toBe(events);
  });
});
