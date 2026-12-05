import {
  ApiError,
  blockPanda,
  buyItem,
  claimDailyBamboo,
  creditCoinPack,
  exchange,
  getLikesReceived,
  getSubscription,
  getWallet,
  lightLantern,
  likeProfile,
  playFlute,
  seedBamboo,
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

let userCounter = 0;
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 5, 12, 0, 0));
  setApiUser(`wallet-user-${userCounter++}`, "me@example.com");
});
afterEach(() => {
  jest.useRealTimers();
  setApiUser(null);
});

describe("wallet mock", () => {
  it("starts empty and can be seeded", async () => {
    expect((await run(getWallet())).bamboo).toBe(0);
    seedBamboo(20);
    expect((await run(getWallet())).bamboo).toBe(20);
  });

  it("claims once per calendar day", async () => {
    const first = await run(claimDailyBamboo());
    expect(first.bamboo).toBe(5);
    expect(first.nextDailyClaimAt).not.toBeNull();
    await expect(run(claimDailyBamboo())).rejects.toMatchObject({
      status: 409,
    });
    jest.setSystemTime(new Date(2026, 11, 6, 0, 5, 0));
    const next = await run(claimDailyBamboo());
    expect(next.bamboo).toBe(10);
  });

  it("buys items and refuses when short", async () => {
    seedBamboo(20);
    const wallet = await run(buyItem("superLike1"));
    expect(wallet).toMatchObject({ bamboo: 5, extraSuperLikes: 1 });
    const undo = await run(buyItem("undo1"));
    expect(undo).toMatchObject({ bamboo: 0, extraUndos: 1 });
    const error = await run(buyItem("undo1")).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe("Not enough bamboo.");
    expect((error as ApiError).status).toBe(400);
    expect((await run(getWallet())).bamboo).toBe(0);
  });

  it("rejects unknown items", async () => {
    await expect(run(buyItem("nope"))).rejects.toMatchObject({ status: 400 });
  });

  it("uses extras before the 429, then throws it", async () => {
    seedBamboo(30);
    await run(buyItem("superLike1"));
    // Free: 1 super-like per day, then 1 extra.
    await run(likeProfile("p2", { superLike: true }));
    await run(likeProfile("p4", { superLike: true }));
    expect((await run(getWallet())).extraSuperLikes).toBe(0);
    await expect(
      run(likeProfile("p6", { superLike: true })),
    ).rejects.toMatchObject({ status: 429, perk: "superLikes" });
  });

  it("uses extra undos after the daily undo", async () => {
    seedBamboo(10);
    await run(buyItem("undo1"));
    await run(undoSwipe("p2"));
    await run(undoSwipe("p2"));
    expect((await run(getWallet())).extraUndos).toBe(0);
    await expect(run(undoSwipe("p2"))).rejects.toMatchObject({ status: 429 });
  });

  it("refunds the daily super-like on undo", async () => {
    await run(likeProfile("p2", { superLike: true }));
    await run(undoSwipe("p2"));
    const sub = await run(getSubscription());
    expect(sub.usage).toMatchObject({ superLikes: 0, undos: 1 });
    // The refunded super-like can be used again today.
    await run(likeProfile("p4", { superLike: true }));
  });

  it("refunds a bought extra super-like on undo", async () => {
    seedBamboo(15);
    await run(buyItem("superLike1"));
    await run(likeProfile("p2", { superLike: true }));
    await run(likeProfile("p4", { superLike: true }));
    expect((await run(getWallet())).extraSuperLikes).toBe(0);
    await run(undoSwipe("p4"));
    expect((await run(getWallet())).extraSuperLikes).toBe(1);
    expect((await run(getSubscription())).usage.superLikes).toBe(1);
  });

  it("forgets a like's charge when the panda is blocked", async () => {
    await run(likeProfile("p2", { superLike: true }));
    await run(blockPanda("p2"));
    await run(undoSwipe("p2"));
    expect((await run(getSubscription())).usage.superLikes).toBe(1);
  });

  it("does not refund a daily count from an earlier day", async () => {
    await run(likeProfile("p2"));
    jest.setSystemTime(new Date(2026, 11, 6, 12, 0, 0));
    await run(undoSwipe("p2"));
    expect((await run(getSubscription())).usage.likes).toBe(0);
  });

  it("pays the monthly bonus when moving to a paid plan", async () => {
    await run(updateSubscription("plus"));
    expect((await run(getWallet())).bamboo).toBe(50);
    await run(updateSubscription("premium"));
    expect((await run(getWallet())).bamboo).toBe(200);
    await run(updateSubscription("free"));
    expect((await run(getWallet())).bamboo).toBe(200);
  });

  it("credits a pack in coins once per payment", async () => {
    const first = await run(creditCoinPack("medium", "tr_1"));
    expect(first).toMatchObject({ coins: 200, bamboo: 0 });
    expect((await run(creditCoinPack("medium", "tr_1"))).coins).toBe(200);
    expect((await run(creditCoinPack("small", "tr_2"))).coins).toBe(260);
    await expect(run(creditCoinPack("huge", "tr_3"))).rejects.toMatchObject({
      status: 400,
    });
  });

  it("exchanges coins for bamboo, a lantern and a flute", async () => {
    seedBamboo(0, 140);
    expect(await run(exchange("bamboo50"))).toMatchObject({
      coins: 130,
      bamboo: 50,
    });
    expect(await run(exchange("bamboo220"))).toMatchObject({
      coins: 90,
      bamboo: 270,
    });
    expect(await run(exchange("lantern"))).toMatchObject({
      coins: 60,
      lanterns: 1,
    });
    expect(await run(exchange("flute"))).toMatchObject({
      coins: 0,
      flutes: 1,
    });
  });

  it("refuses an exchange when short of coins or for an unknown item", async () => {
    seedBamboo(0, 20);
    const error = await run(exchange("lantern")).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe("Not enough coins.");
    expect((error as ApiError).status).toBe(400);
    await expect(run(exchange("nope"))).rejects.toMatchObject({ status: 400 });
    expect((await run(getWallet())).coins).toBe(20);
  });

  it("lights a lantern for a 30-minute boost on Free and extends it", async () => {
    await expect(run(lightLantern())).rejects.toMatchObject({ status: 400 });
    seedBamboo(0, 60);
    await run(exchange("lantern"));
    await run(exchange("lantern"));
    const first = await run(lightLantern());
    const second = await run(lightLantern());
    const until = (sub: typeof first) =>
      new Date(sub.boost.activeUntil ?? 0).getTime();
    // The mock delay moves the fake clock a little, so check the length, not the exact start.
    expect(until(first) - Date.now()).toBeGreaterThan(29 * 60 * 1000);
    expect(until(first) - Date.now()).toBeLessThanOrEqual(30 * 60 * 1000);
    expect(until(second) - until(first)).toBe(30 * 60 * 1000);
    expect((await run(getWallet())).lanterns).toBe(0);
    // Free still cannot use Premium's own boost.
    await expect(run(startBoost())).rejects.toMatchObject({ status: 403 });
  });

  it("plays a flute to show who liked you for 24 hours on Free", async () => {
    expect((await run(getLikesReceived())).pandas).toEqual([]);
    seedBamboo(0, 120);
    await expect(run(playFlute())).rejects.toMatchObject({ status: 400 });
    await run(exchange("flute"));
    await run(exchange("flute"));
    const played = await run(playFlute());
    expect(played.flutes).toBe(1);
    expect(played.likesUnlockedUntil).not.toBeNull();
    expect((await run(getLikesReceived())).pandas.length).toBeGreaterThan(0);
    await expect(run(playFlute())).rejects.toMatchObject({ status: 409 });
    jest.setSystemTime(new Date(2026, 11, 6, 12, 1, 0));
    expect((await run(getLikesReceived())).pandas).toEqual([]);
    expect((await run(getWallet())).likesUnlockedUntil).toBeNull();
  });

  it("gives the demo account bamboo and coins once", async () => {
    seedBamboo(20, 30);
    seedBamboo(20, 30);
    expect(await run(getWallet())).toMatchObject({ bamboo: 20, coins: 30 });
  });
});
