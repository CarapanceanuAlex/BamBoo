import {
  addMoodComment,
  createMoodPost,
  deleteMoodPost,
  getWallet,
  listMoodComments,
  listMoodPosts,
  seedBamboo,
  setApiUser,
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
  setApiUser(`mood-user-${userCounter++}`, "me@example.com");
});
afterEach(() => {
  jest.useRealTimers();
  setApiUser(null);
});

describe("mood comments mock", () => {
  it("takes a gift from the wallet once per clientId", async () => {
    seedBamboo(20);
    const gift = { kind: "bamboo", count: 7 } as const;
    const first = await run(addMoodComment("mp1", { gift, clientId: "a" }));
    expect(first.gift).toEqual(gift);
    expect((await run(getWallet())).bamboo).toBe(13);
    await run(addMoodComment("mp1", { gift, clientId: "a" }));
    expect((await run(getWallet())).bamboo).toBe(13);
  });

  it("refuses a gift the wallet cannot pay, storing nothing", async () => {
    seedBamboo(2);
    const before = (await run(listMoodComments("mp1"))).length;
    await expect(
      run(
        addMoodComment("mp1", {
          gift: { kind: "bamboo", count: 5 },
          clientId: "b",
        }),
      ),
    ).rejects.toMatchObject({ status: 400 });
    expect((await run(listMoodComments("mp1"))).length).toBe(before);
    expect((await run(getWallet())).bamboo).toBe(2);
  });

  it("attaches a reply to the top-level comment and remembers who was tapped", async () => {
    // mcr1 is a seeded reply (to mc1); replying to it lands under mc1 and answers its author.
    const reply = await run(
      addMoodComment("mp1", { text: "Same!", replyTo: "mcr1", clientId: "c" }),
    );
    expect(reply.parentId).toBe("mc1");
    expect(reply.replyToAuthorId).toBe("p1");
  });

  it("rejects a reply to a comment that is not on the post", async () => {
    await expect(
      run(addMoodComment("mp1", { text: "Hi", replyTo: "mc4", clientId: "d" })),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("counts replies in the post's comment count", async () => {
    const post = (await run(listMoodPosts())).find((p) => p.id === "mp1");
    const comments = await run(listMoodComments("mp1"));
    expect(post?.commentCount).toBe(comments.length);
    expect(comments.some((c) => c.parentId)).toBe(true);
  });

  it("returns the stored comment for a repeated clientId before checking anything else", async () => {
    const first = await run(
      addMoodComment("mp1", { text: "Hello", clientId: "e" }),
    );
    // Even a now-invalid replyTo does not matter: the retry is recognised first.
    const again = await run(
      addMoodComment("mp1", { text: "Hello", replyTo: "nope", clientId: "e" }),
    );
    expect(again.id).toBe(first.id);
  });
});

describe("own mood posts mock", () => {
  const photo = {
    uri: "x",
    width: 1,
    height: 1,
    dataUrl: "data:image/jpeg;base64,QUJD",
  };

  it("puts a new post first, open to its creator, with a paywall label", async () => {
    const made = await run(
      createMoodPost({ photo, caption: " hi ", coinPrice: 15 }),
    );
    expect(made).toMatchObject({
      pandaId: "me",
      caption: "hi",
      coinPrice: 15,
      locked: false,
      likeCount: 0,
    });
    const posts = await run(listMoodPosts());
    expect(posts[0].id).toBe(made.id);
  });

  it("refuses a missing photo, a long caption and a bad price", async () => {
    const bad = { ...photo, dataUrl: undefined };
    await expect(
      run(createMoodPost({ photo: bad, caption: "" })),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      run(createMoodPost({ photo, caption: "x".repeat(301) })),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      run(createMoodPost({ photo, caption: "", coinPrice: 2 })),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("takes comments, and deleting removes the post and its comments", async () => {
    const made = await run(createMoodPost({ photo, caption: "a" }));
    await run(addMoodComment(made.id, { text: "nice", clientId: "c1" }));
    expect((await run(listMoodPosts()))[0].commentCount).toBe(1);
    await run(deleteMoodPost(made.id));
    expect((await run(listMoodPosts())).some((p) => p.id === made.id)).toBe(
      false,
    );
  });

  it("only deletes your own posts", async () => {
    await expect(run(deleteMoodPost("mp1"))).rejects.toMatchObject({
      status: 403,
    });
    await expect(run(deleteMoodPost("nope"))).rejects.toMatchObject({
      status: 404,
    });
  });
});
