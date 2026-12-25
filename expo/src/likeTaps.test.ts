import { LikeTaps } from "./likeTaps";

const post = { id: "p", likedByMe: false, likeCount: 3 };
const ok = async () => {};
const fail = async () => {
  throw new Error("offline");
};

describe("LikeTaps", () => {
  it("keeps a saved like over a read that started before it", async () => {
    const taps = new LikeTaps();
    const early = taps.startRead();
    await taps.save("p", true, ok);
    expect(taps.shown(early, post)).toEqual({
      id: "p",
      likedByMe: true,
      likeCount: 4,
    });
    // A later read knows better, also when someone unliked it on another device.
    expect(taps.shown(taps.startRead(), post)).toBe(post);
  });

  it("shows a like that is still being sent", () => {
    const taps = new LikeTaps();
    void taps.save("p", true, () => new Promise(() => {}));
    expect(taps.shown(taps.startRead(), post).likedByMe).toBe(true);
  });

  it("goes back to what the server has when the latest tap fails", async () => {
    const taps = new LikeTaps();
    const first = taps.save("p", true, ok);
    const second = taps.save("p", false, fail);
    expect(await first).toBeNull();
    expect(await second).toBe(true);
    expect(taps.shown(taps.startRead(), post)).toBe(post);
  });

  it("keeps a saved like over an early read when the unlike after it fails", async () => {
    const taps = new LikeTaps();
    const early = taps.startRead();
    await taps.save("p", true, ok);
    await taps.save("p", false, fail);
    expect(taps.shown(early, post).likedByMe).toBe(true);
  });

  it("ignores the failure of an older tap and sends in order", async () => {
    const taps = new LikeTaps();
    const sent: string[] = [];
    const first = taps.save("p", true, async () => {
      sent.push("on");
      return fail();
    });
    const second = taps.save("p", false, async () => sent.push("off"));
    expect(await first).toBeNull();
    expect(await second).toBeNull();
    expect(sent).toEqual(["on", "off"]);
  });
});
