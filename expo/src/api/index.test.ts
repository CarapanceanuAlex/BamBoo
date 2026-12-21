import { pandas } from "../data";
import type { Photo, UserProfile } from "../types";
import {
  ApiError,
  blockPanda,
  createMoodPost,
  deleteMoodPost,
  getMyEarnings,
  deleteAccount,
  deleteMatch,
  getMe,
  getMyStatus,
  setMyStatus,
  haversineKm,
  likeProfile,
  listNotifications,
  getLikesReceived,
  listBlocks,
  listDiscoverProfiles,
  listMatches,
  listMessages,
  reportPanda,
  getWallet,
  seedBamboo,
  sendMessage,
  setApiUser,
  unblockPanda,
  upcomingNotifications,
  updateMyProfile,
  withMyDistance,
} from "./index";

// Every api call waits on a mock delay; run it under fake timers.
async function run<T>(promise: Promise<T>): Promise<T> {
  const settled = promise.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await jest.advanceTimersByTimeAsync(1000);
  const result = await settled;
  if ("error" in result) throw result.error;
  return result.value;
}

const photo = (id: string): Photo => ({
  id,
  url: id,
  thumbUrl: id,
  alt: "",
  source: "user",
});

const profile = (over: Partial<UserProfile> = {}): UserProfile => ({
  name: "Me",
  age: 25,
  bio: "",
  photos: [photo("a")],
  interests: ["tea", "hiking", "books"],
  location: "Paris, France",
  ...over,
});

let userCounter = 0;
beforeEach(() => {
  jest.useFakeTimers();
  setApiUser(`user-${userCounter++}`, "me@example.com");
});
afterEach(() => {
  jest.useRealTimers();
  setApiUser(null);
});

describe("status", () => {
  it("saves, trims and clears the note", async () => {
    expect(await run(getMyStatus())).toBeNull();
    const saved = await run(setMyStatus("  napping  "));
    expect(saved?.text).toBe("napping");
    expect(await run(getMyStatus())).toEqual(saved);
    expect(await run(setMyStatus("   "))).toBeNull();
    await expect(run(setMyStatus("a".repeat(61)))).rejects.toMatchObject({
      status: 400,
    });
  });
});

describe("profile", () => {
  it("starts with a null profile", async () => {
    expect((await run(getMe())).profile).toBeNull();
  });

  it("saves a profile and forces species to giant", async () => {
    const saved = await run(
      updateMyProfile({ ...profile(), species: "red" } as UserProfile),
    );
    expect(saved.profile?.species).toBe("giant");
    expect((await run(getMe())).profile?.name).toBe("Me");
  });

  it("rejects 0 photos", async () => {
    await expect(run(updateMyProfile(profile({ photos: [] })))).rejects.toThrow(
      "Add 1 to 6 photos.",
    );
  });

  it("rejects 7 photos", async () => {
    const photos = Array.from({ length: 7 }, (_, i) => photo(`p${i}`));
    await expect(run(updateMyProfile(profile({ photos })))).rejects.toThrow(
      ApiError,
    );
  });

  it("rejects calls without a user", async () => {
    setApiUser(null);
    await expect(run(getMe())).rejects.toMatchObject({ status: 401 });
  });
});

describe("per-user isolation", () => {
  it("keeps matches separate", async () => {
    setApiUser("iso-a");
    await run(deleteMatch((await run(listMatches()))[0].id));
    const aCount = (await run(listMatches())).length;
    setApiUser("iso-b");
    expect((await run(listMatches())).length).toBe(aCount + 1);
  });

  it("keeps blocks separate", async () => {
    setApiUser("iso-a");
    await run(blockPanda("p5"));
    setApiUser("iso-b");
    expect(await run(listBlocks())).toEqual([]);
  });

  it("keeps threads separate", async () => {
    setApiUser("iso-a");
    const matchId = (await run(listMatches()))[0].id;
    await run(sendMessage(matchId, "hello a", "c1"));
    setApiUser("iso-b");
    const texts = (await run(listMessages(matchId))).map((m) => m.text);
    expect(texts).not.toContain("hello a");
  });
});

describe("begin() guard", () => {
  it("throws when the user changes while a request is in flight", async () => {
    setApiUser("guard-a");
    const pending = run(getMe());
    pending.catch(() => {});
    setApiUser("guard-b");
    await expect(pending).rejects.toMatchObject({ status: 401 });
  });
});

describe("chat GIFs", () => {
  const gif = {
    url: "https://static.klipy.com/a.gif",
    width: 200,
    height: 100,
  };

  it("stores a GIF with its caption and previews it", async () => {
    const match = (await run(listMatches()))[0];
    const sent = await run(sendMessage(match.id, "ha", "gif1", { gif }));
    expect(sent.gif).toEqual(gif);
    const after = (await run(listMatches())).find((m) => m.id === match.id);
    expect(after?.lastMessage).toBe("GIF: ha");
  });

  it("rejects photos together with a GIF, and a bad GIF", async () => {
    const matchId = (await run(listMatches()))[0].id;
    const photos = [{ uri: "x", width: 1, height: 1 }];
    await expect(
      run(sendMessage(matchId, "", "gif2", { gif, photos })),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      run(
        sendMessage(matchId, "", "gif3", { gif: { ...gif, url: "http://x" } }),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("chat gifts", () => {
  it("deducts one item and stores a gift message", async () => {
    seedBamboo(5);
    const matchId = (await run(listMatches()))[0].id;
    const sent = await run(
      sendMessage(matchId, "", "g1", { gift: { kind: "bamboo", count: 1 } }),
    );
    expect(sent.gift).toEqual({ kind: "bamboo", count: 1 });
    expect((await run(getWallet())).bamboo).toBe(4);
  });

  it("refuses a gift together with text", async () => {
    seedBamboo(5);
    const matchId = (await run(listMatches()))[0].id;
    await expect(
      run(
        sendMessage(matchId, "hi", "g5", {
          gift: { kind: "bamboo", count: 1 },
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect((await run(getWallet())).bamboo).toBe(5);
  });

  it("deducts the whole count and rejects more than owned", async () => {
    seedBamboo(5);
    const matchId = (await run(listMatches()))[0].id;
    await run(
      sendMessage(matchId, "", "g3", { gift: { kind: "bamboo", count: 3 } }),
    );
    expect((await run(getWallet())).bamboo).toBe(2);
    const attempt = run(
      sendMessage(matchId, "", "g4", { gift: { kind: "bamboo", count: 3 } }),
    );
    await expect(attempt).rejects.toMatchObject({
      message: "You only have 2 bamboo.",
      status: 400,
    });
    expect((await run(getWallet())).bamboo).toBe(2);
  });

  it("does not deduct twice when a retry reuses the clientId", async () => {
    seedBamboo(5);
    const matchId = (await run(listMatches()))[0].id;
    const gift = { kind: "bamboo", count: 1 } as const;
    await run(sendMessage(matchId, "", "same", { gift }));
    await run(sendMessage(matchId, "", "same", { gift }));
    expect((await run(getWallet())).bamboo).toBe(4);
  });

  it("rejects a gift the wallet cannot cover", async () => {
    const matchId = (await run(listMatches()))[0].id;
    const attempt = run(
      sendMessage(matchId, "", "g2", { gift: { kind: "lantern", count: 1 } }),
    );
    await expect(attempt).rejects.toBeInstanceOf(ApiError);
    await expect(attempt).rejects.toMatchObject({
      message: "You don't have any lanterns left.",
    });
    const texts = await run(listMessages(matchId));
    expect(texts.some((m) => m.gift)).toBe(false);
  });
});

describe("matches and messages", () => {
  it("dedupes sendMessage by clientId", async () => {
    const matchId = (await run(listMatches()))[0].id;
    const first = await run(sendMessage(matchId, "hi", "same"));
    const second = await run(sendMessage(matchId, "hi", "same"));
    expect(second.id).toBe(first.id);
    const mine = (await run(listMessages(matchId))).filter(
      (m) => m.id === first.id,
    );
    expect(mine).toHaveLength(1);
  });

  it("stores different clientIds as different messages", async () => {
    const matchId = (await run(listMatches()))[0].id;
    const a = await run(sendMessage(matchId, "hi", "one"));
    const b = await run(sendMessage(matchId, "hi", "two"));
    expect(a.id).not.toBe(b.id);
  });

  it("updates the match's last message", async () => {
    const matchId = (await run(listMatches()))[0].id;
    await run(sendMessage(matchId, "latest", "c"));
    const match = (await run(listMatches())).find((m) => m.id === matchId);
    expect(match?.lastMessage).toBe("latest");
  });

  it("rejects a message to an unknown match", async () => {
    await expect(run(sendMessage("nope", "hi", "c"))).rejects.toMatchObject({
      status: 404,
    });
  });

  it("likeProfile creates a match once", async () => {
    const before = (await run(listMatches())).length;
    const matched = pandas.find((p) => !initialPandaIds().includes(p.id))!;
    const first = await run(likeProfile(matched.id));
    const again = await run(likeProfile(matched.id));
    expect(again?.id).toBe(first?.id);
    expect(await run(listMatches())).toHaveLength(before + 1);
  });

  it("likeProfile marks a super-like", async () => {
    const target = pandas.find((p) => !initialPandaIds().includes(p.id))!;
    const match = await run(likeProfile(target.id, { superLike: true }));
    expect(match?.superLike).toBe(true);
  });

  it("likeProfile returns null for an unknown panda", async () => {
    expect(await run(likeProfile("nope"))).toBeNull();
  });

  it("deleteMatch removes the match and its thread", async () => {
    const matchId = (await run(listMatches()))[0].id;
    await run(sendMessage(matchId, "bye", "c"));
    await run(deleteMatch(matchId));
    expect((await run(listMatches())).some((m) => m.id === matchId)).toBe(
      false,
    );
  });
});

// Panda ids the seeded matches already cover.
function initialPandaIds() {
  return ["p1", "p3"];
}

describe("blocks", () => {
  it("hides a blocked panda from Discover and lists the block", async () => {
    await run(blockPanda("p2"));
    expect((await run(listDiscoverProfiles())).some((p) => p.id === "p2")).toBe(
      false,
    );
    expect((await run(listBlocks())).map((b) => b.pandaId)).toEqual(["p2"]);
  });

  it("blocks once even when called twice", async () => {
    await run(blockPanda("p2"));
    await run(blockPanda("p2"));
    expect(await run(listBlocks())).toHaveLength(1);
  });

  it("deletes the match with a blocked panda", async () => {
    await run(blockPanda("p1"));
    expect((await run(listMatches())).some((m) => m.pandaId === "p1")).toBe(
      false,
    );
  });

  it("unblock restores the panda to Discover", async () => {
    await run(blockPanda("p2"));
    await run(unblockPanda("p2"));
    expect((await run(listDiscoverProfiles())).some((p) => p.id === "p2")).toBe(
      true,
    );
    expect(await run(listBlocks())).toEqual([]);
  });
});

describe("deleteAccount", () => {
  it("wipes the user's data", async () => {
    await run(updateMyProfile(profile()));
    await run(blockPanda("p2"));
    await run(deleteAccount());
    expect((await run(getMe())).profile).toBeNull();
    expect(await run(listBlocks())).toEqual([]);
  });
});

describe("distance", () => {
  const paris = { lat: 48.8566, lng: 2.3522 };
  const london = { lat: 51.5074, lng: -0.1278 };

  it("haversine Paris-London is within 1% of 343.5 km", () => {
    expect(Math.abs(haversineKm(paris, london) - 343.5) / 343.5).toBeLessThan(
      0.01,
    );
  });

  it("haversine of the same point is 0", () => {
    expect(haversineKm(paris, paris)).toBe(0);
  });

  it("falls back to the mock distance without user coords", async () => {
    await run(updateMyProfile(profile()));
    expect(withMyDistance(pandas[0])).toBe(pandas[0]);
  });

  it("places every panda 1 to 50 km from the user", async () => {
    await run(updateMyProfile(profile({ coords: paris })));
    for (const p of pandas) {
      const { distanceKm } = withMyDistance(p);
      expect(distanceKm).toBeGreaterThanOrEqual(1);
      expect(distanceKm).toBeLessThanOrEqual(50);
    }
  });

  it("is deterministic per panda", async () => {
    await run(updateMyProfile(profile({ coords: paris })));
    expect(withMyDistance(pandas[0])).toEqual(withMyDistance(pandas[0]));
  });

  it("differs when the user's coords differ", async () => {
    await run(updateMyProfile(profile({ coords: paris })));
    const fromParis = withMyDistance(pandas[0]).coords;
    await run(updateMyProfile(profile({ coords: london })));
    expect(withMyDistance(pandas[0]).coords).not.toEqual(fromParis);
  });
});

describe("reports", () => {
  it("blocks the reported panda", async () => {
    await run(reportPanda("p1", "Harassment", "rude"));
    expect((await run(listBlocks())).map((b) => b.pandaId)).toContain("p1");
  });

  it("rejects details over 500 characters", async () => {
    await expect(
      run(reportPanda("p1", "Other", "x".repeat(501))),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe("creator earnings", () => {
  const post = (over: { coinPrice?: number; requiredTier?: "plus" } = {}) =>
    createMoodPost({
      photo: {
        uri: "x",
        width: 1,
        height: 1,
        dataUrl: "data:image/png;base64,iVBORw0KGgo=",
      },
      caption: "hi",
      ...over,
    });

  it("earns nothing before the first fan unlock", async () => {
    await run(post({ coinPrice: 15 }));
    jest.advanceTimersByTime(80_000);
    expect((await run(getMyEarnings())).totalCoins).toBe(0);
  });

  it("credits 80% per unlock once, however often it is read", async () => {
    await run(post({ coinPrice: 15 }));
    jest.advanceTimersByTime(3 * 90_000);
    await run(getWallet());
    const wallet = await run(getWallet());
    expect(wallet.coins).toBe(36);
    const earnings = await run(getMyEarnings());
    expect(earnings.totalCoins).toBe(36);
    expect(earnings.posts[0]).toMatchObject({ unlocks: 3, coins: 36 });
  });

  it("stops at 6 unlocks per post", async () => {
    await run(post({ coinPrice: 10 }));
    jest.advanceTimersByTime(20 * 90_000);
    const earnings = await run(getMyEarnings());
    expect(earnings.posts[0].unlocks).toBe(6);
    expect(earnings.totalCoins).toBe(48);
  });

  it("earns nothing from a plan-only post", async () => {
    await run(post({ requiredTier: "plus" }));
    jest.advanceTimersByTime(10 * 90_000);
    const earnings = await run(getMyEarnings());
    expect(earnings.posts).toEqual([]);
    expect(earnings.totalCoins).toBe(0);
  });

  it("keeps the lifetime total after the post is deleted", async () => {
    const created = await run(post({ coinPrice: 15 }));
    jest.advanceTimersByTime(2 * 90_000);
    expect((await run(getMyEarnings())).totalCoins).toBe(24);
    await run(deleteMoodPost(created.id));
    const earnings = await run(getMyEarnings());
    expect(earnings.posts).toEqual([]);
    expect(earnings.totalCoins).toBe(24);
    expect((await run(getWallet())).coins).toBe(24);
  });
});

describe("notifications feed", () => {
  const MIN = 60_000;
  const kinds = (events: { kind: string }[]) => events.map((e) => e.kind);

  it("has nothing before 2 minutes", async () => {
    await run(getMe());
    jest.advanceTimersByTime(2 * MIN - 5000);
    expect(await run(listNotifications())).toEqual([]);
  });

  it("super-likes at 2 minutes and matches at 3", async () => {
    await run(getMe());
    jest.advanceTimersByTime(2 * MIN + 1000);
    const first = await run(listNotifications());
    expect(kinds(first)).toEqual(["superLike"]);
    jest.advanceTimersByTime(MIN);
    const second = await run(listNotifications());
    expect(kinds(second)).toEqual(["superLike", "match"]);
    const match = second[1];
    const matches = await run(listMatches());
    expect(matches.some((m) => m.id === match.matchId)).toBe(true);
    const likes = await run(getLikesReceived());
    expect(likes.count).toBeGreaterThan(0);
  });

  it("adds the super-liker to the likes received", async () => {
    await run(getMe());
    const before = (await run(getLikesReceived())).count;
    jest.advanceTimersByTime(2 * MIN + 1000);
    const [event] = await run(listNotifications());
    const after = await run(getLikesReceived());
    expect(after.count).toBe(before + 1);
    // Free plan: only the count.
    expect(after.pandas).toEqual([]);
    expect(event.pandaId).toBeDefined();
  });

  it("makes no double events on repeated calls and pages with after", async () => {
    await run(getMe());
    jest.advanceTimersByTime(3 * MIN + 1000);
    const all = await run(listNotifications());
    expect(all).toHaveLength(2);
    expect(await run(listNotifications())).toEqual(all);
    expect(await run(listNotifications(all[0].id))).toEqual([all[1]]);
    expect(await run(listNotifications(all[1].id))).toEqual([]);
    expect(all[0].id < all[1].id).toBe(true);
  });

  it("alternates every 5 minutes and stops at 3 of each", async () => {
    await run(getMe());
    jest.advanceTimersByTime(60 * MIN);
    const all = await run(listNotifications());
    expect(kinds(all)).toEqual([
      "superLike",
      "match",
      "superLike",
      "match",
      "superLike",
      "match",
    ]);
    expect(new Set(all.map((e) => e.pandaId)).size).toBe(6);
  });

  it("does not match a panda that is already matched or blocked", async () => {
    await run(getMe());
    const matched = (await run(listMatches())).map((m) => m.pandaId);
    await run(blockPanda("p1"));
    jest.advanceTimersByTime(60 * MIN);
    const all = await run(listNotifications());
    for (const e of all) {
      expect(matched).not.toContain(e.pandaId);
      expect(e.pandaId).not.toBe("p1");
    }
  });

  it("creates an earnings event for each fan unlock", async () => {
    await run(
      createMoodPost({
        photo: {
          uri: "x",
          width: 1,
          height: 1,
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
        },
        caption: "hi",
        coinPrice: 15,
      }),
    );
    jest.advanceTimersByTime(2 * 90_000);
    const events = (await run(listNotifications())).filter(
      (e) => e.kind === "earnings",
    );
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ coins: 12 });
    expect(events[0].postId).toBeDefined();
    expect(events[0].pandaId).toBeDefined();
    // Settling through the wallet first does not lose or repeat them.
    expect(
      (await run(listNotifications())).filter((e) => e.kind === "earnings"),
    ).toHaveLength(2);
  });

  it("upcomingNotifications predicts without changing anything", async () => {
    await run(getMe());
    await run(
      createMoodPost({
        photo: {
          uri: "x",
          width: 1,
          height: 1,
          dataUrl: "data:image/png;base64,iVBORw0KGgo=",
        },
        caption: "hi",
        coinPrice: 15,
      }),
    );
    const matchesBefore = await run(listMatches());
    const coinsBefore = (await run(getWallet())).coins;
    const upcoming = await run(upcomingNotifications(Date.now() + 10 * MIN));
    expect(kinds(upcoming)).toEqual(
      expect.arrayContaining(["earnings", "superLike", "match"]),
    );
    const times = upcoming.map((e) => e.createdAt);
    expect([...times].sort()).toEqual(times);
    expect(await run(listMatches())).toEqual(matchesBefore);
    expect((await run(getWallet())).coins).toBe(coinsBefore);
    expect(await run(listNotifications())).toEqual([]);
    // The predicted match is the one that gets made.
    jest.advanceTimersByTime(10 * MIN);
    const real = await run(listNotifications());
    const predicted = upcoming.find((e) => e.kind === "match");
    expect(real.find((e) => e.kind === "match")?.matchId).toBe(
      predicted?.matchId,
    );
  });
});
