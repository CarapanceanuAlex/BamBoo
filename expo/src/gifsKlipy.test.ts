import { isSentGif, toSentGif } from "./gifsKlipy";

describe("toSentGif and isSentGif", () => {
  it("keeps what is sent and drops the preview", () => {
    expect(
      toSentGif({
        id: "1",
        previewUrl: "https://static.klipy.com/p.gif",
        url: "https://static.klipy.com/a.gif",
        width: 2,
        height: 1,
        title: "Panda",
      }),
    ).toEqual({
      url: "https://static.klipy.com/a.gif",
      width: 2,
      height: 1,
      title: "Panda",
    });
  });
  it("accepts only an https GIF with a size", () => {
    expect(
      isSentGif({ url: "https://static.klipy.com/a.gif", width: 2, height: 1 }),
    ).toBe(true);
    expect(isSentGif({ url: "http://x/a.gif", width: 2, height: 1 })).toBe(
      false,
    );
    expect(
      isSentGif({ url: "https://evil.test/a.gif", width: 2, height: 1 }),
    ).toBe(false);
    expect(
      isSentGif({ url: "https://static.klipy.com/a.gif", width: 0, height: 1 }),
    ).toBe(false);
    expect(isSentGif(undefined)).toBe(false);
  });
});
