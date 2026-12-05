import { BOOST_COOLDOWN_MS, BOOST_DURATION_MS } from "../tiers";
import {
  ApiError,
  getLikesReceived,
  getSubscription,
  likeProfile,
  limitPerk,
  listDiscoverProfiles,
  setApiUser,
  startBoost,
  undoSwipe,
  updateSubscription,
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

// p1, p3, p5 and p7 start matched, and liking a match is free; these ids are not.
const superLike = async (ids: string[]) => {
  for (const id of ids) await run(likeProfile(id, { superLike: true }));
};

let userCounter = 0;
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 5, 12, 0, 0));
  setApiUser(`sub-user-${userCounter++}`, "me@example.com");
});
afterEach(() => {
  jest.useRealTimers();
  setApiUser(null);
});

describe("subscription", () => {
  it("starts on Free with empty counters", async () => {
    const sub = await run(getSubscription());
    expect(sub.tier).toBe("free");
    expect(sub.renewsAt).toBeNull();
    expect(sub.usage).toMatchObject({ likes: 0, superLikes: 0, undos: 0 });
  });

  it("switches plan with a renewal a month out, and back to Free", async () => {
    const plus = await run(updateSubscription("plus"));
    expect(plus.tier).toBe("plus");
    expect(new Date(plus.renewsAt!).getMonth()).toBe(0);
    const free = await run(updateSubscription("free"));
    expect(free.renewsAt).toBeNull();
  });

  it("keeps plans per user", async () => {
    await run(updateSubscription("premium"));
    setApiUser("someone-else");
    expect((await run(getSubscription())).tier).toBe("free");
  });
});

describe("limits", () => {
  it("allows one super-like on Free, then answers 429 limit_reached", async () => {
    await run(likeProfile("p2", { superLike: true }));
    const error = await run(likeProfile("p4", { superLike: true })).catch(
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 429,
      code: "limit_reached",
      perk: "superLikes",
    });
    expect(limitPerk(error)).toBe("superLikes");
    expect((await run(getSubscription())).usage.superLikes).toBe(1);
  });

  it("gives Bamboo+ five super-likes and Premium no limit", async () => {
    await run(updateSubscription("plus"));
    await superLike(["p2", "p4", "p6", "p8", "p9"]);
    await expect(
      run(likeProfile("p10", { superLike: true })),
    ).rejects.toMatchObject({ status: 429, perk: "superLikes" });
    await run(updateSubscription("premium"));
    await expect(
      run(likeProfile("p10", { superLike: true })),
    ).resolves.toBeTruthy();
  });

  it("does not count a like on an existing match", async () => {
    await run(likeProfile("p2"));
    await run(likeProfile("p2"));
    expect((await run(getSubscription())).usage.likes).toBe(1);
  });

  it("allows one undo on Free, then limit_reached, and drops the match", async () => {
    await run(likeProfile("p2"));
    expect((await run(getLikesReceived())).count).toBe(3);
    await run(undoSwipe("p2"));
    expect((await run(getLikesReceived())).count).toBe(4);
    await expect(run(undoSwipe("p4"))).rejects.toMatchObject({
      status: 429,
      code: "limit_reached",
      perk: "undos",
    });
  });

  it("resets counters at local midnight", async () => {
    await run(likeProfile("p2", { superLike: true }));
    jest.setSystemTime(new Date(2026, 11, 6, 0, 0, 1));
    const sub = await run(getSubscription());
    expect(sub.usage.superLikes).toBe(0);
    await expect(
      run(likeProfile("p4", { superLike: true })),
    ).resolves.toBeTruthy();
  });
});

describe("likes received", () => {
  it("gives Free the count but no profiles", async () => {
    const likes = await run(getLikesReceived());
    expect(likes.count).toBe(4);
    expect(likes.pandas).toEqual([]);
  });

  it("gives Bamboo+ the profiles, and a match removes one", async () => {
    await run(updateSubscription("plus"));
    const likes = await run(getLikesReceived());
    expect(likes.pandas).toHaveLength(4);
    await run(likeProfile(likes.pandas[0].id));
    expect((await run(getLikesReceived())).count).toBe(3);
  });
});

describe("boost", () => {
  it("needs Premium", async () => {
    await run(updateSubscription("plus"));
    await expect(run(startBoost())).rejects.toMatchObject({
      status: 403,
      code: "upgrade_required",
      perk: "boost",
    });
  });

  it("runs 30 minutes, then waits a week", async () => {
    await run(updateSubscription("premium"));
    const sub = await run(startBoost());
    const until = new Date(sub.boost.activeUntil!).getTime();
    expect(until).toBeGreaterThan(Date.now());
    expect(new Date(sub.boost.availableAt).getTime() - until).toBe(
      BOOST_COOLDOWN_MS - BOOST_DURATION_MS,
    );
    await expect(run(startBoost())).rejects.toMatchObject({
      status: 429,
      perk: "boost",
      message: "Your boost is already running.",
    });
    jest.setSystemTime(until + 60_000);
    await expect(run(startBoost())).rejects.toThrow(/next boost is ready in/);
    jest.setSystemTime(new Date(sub.boost.availableAt).getTime() + 1);
    await expect(run(startBoost())).resolves.toBeTruthy();
  });
});

describe("discover", () => {
  it("lists boosted profiles first", async () => {
    const list = await run(listDiscoverProfiles());
    expect(list[0].boosted).toBe(true);
    expect(list.slice(1).some((p) => p.boosted)).toBe(false);
  });
});
