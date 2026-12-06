import { isSentGif, normalizeGif, toSentGif } from "./gifsKlipy";

const variant = (url: string, width = 200, height = 100) => ({
  gif: { url, width, height, size: 1 },
});

describe("normalizeGif", () => {
  it("takes the small gif as the full size and the xs gif as the preview", () => {
    const gif = normalizeGif({
      id: 42,
      file: {
        xs: variant("https://static.klipy.com/xs.gif", 50, 25),
        sm: variant("https://static.klipy.com/sm.gif", 200, 100),
        md: variant("https://static.klipy.com/md.gif", 400, 200),
      },
    });
    expect(gif).toEqual({
      id: "42",
      previewUrl: "https://static.klipy.com/xs.gif",
      url: "https://static.klipy.com/sm.gif",
      width: 200,
      height: 100,
    });
  });
  it("keeps the title when there is one", () => {
    expect(
      normalizeGif({
        id: 1,
        title: " Happy panda ",
        file: { sm: variant("https://static.klipy.com/sm.gif") },
      }),
    ).toMatchObject({ title: "Happy panda" });
  });
  it("falls back to another size", () => {
    expect(
      normalizeGif({
        id: "a",
        file: { md: variant("https://static.klipy.com/md.gif") },
      }),
    ).toMatchObject({
      url: "https://static.klipy.com/md.gif",
      previewUrl: "https://static.klipy.com/md.gif",
    });
  });
  it("rejects items without a usable gif or with a non-https url", () => {
    expect(normalizeGif({ id: 1, file: {} })).toBeNull();
    expect(
      normalizeGif({ id: 1, file: { sm: variant("http://x/a.gif") } }),
    ).toBeNull();
    expect(normalizeGif(null)).toBeNull();
    expect(normalizeGif({ type: "ad" })).toBeNull();
  });
});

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
