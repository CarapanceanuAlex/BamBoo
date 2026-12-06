import {
  base64Bytes,
  isValidImageDataUrl,
  gifNote,
  messagePreview,
  photoGrid,
  photoNote,
  toDataUrl,
} from "./chatPhotos";

describe("isValidImageDataUrl", () => {
  it("accepts small jpeg, png and webp", () => {
    for (const mime of ["jpeg", "png", "webp"]) {
      expect(isValidImageDataUrl(`data:image/${mime};base64,QUJD`)).toBe(true);
    }
  });

  it("rejects other types, bad base64 and non-strings", () => {
    expect(isValidImageDataUrl("data:image/gif;base64,QUJD")).toBe(false);
    expect(isValidImageDataUrl("data:text/html;base64,QUJD")).toBe(false);
    expect(isValidImageDataUrl("https://x.test/a.jpg")).toBe(false);
    expect(isValidImageDataUrl("data:image/png;base64,QU JD")).toBe(false);
    expect(isValidImageDataUrl(42)).toBe(false);
  });

  it("enforces the size cap", () => {
    const big = toDataUrl("A".repeat(400));
    expect(isValidImageDataUrl(big, 1000)).toBe(true);
    expect(isValidImageDataUrl(big, 200)).toBe(false);
  });
});

describe("base64Bytes", () => {
  it("accounts for padding", () => {
    expect(base64Bytes("QUJD")).toBe(3);
    expect(base64Bytes("QUI=")).toBe(2);
    expect(base64Bytes("QQ==")).toBe(1);
  });
});

describe("messagePreview", () => {
  it("passes plain text through", () => {
    expect(messagePreview("hi", 0)).toBe("hi");
  });
  it("names the photos, or shows the caption", () => {
    expect(messagePreview("", 1)).toBe("📷 Photo");
    expect(messagePreview("", 3)).toBe("📷 3 photos");
    expect(messagePreview("look", 2)).toBe("📷 look");
  });
});

describe("messagePreview with a gift", () => {
  it("shows a gift in the Matches preview", () => {
    expect(messagePreview("", 0, { kind: "bamboo", count: 1 })).toBe(
      "🎁 Bamboo",
    );
  });
});

describe("photoNote", () => {
  it("tells the model about the photos", () => {
    expect(photoNote(1, "")).toBe("[they sent you a photo]");
    expect(photoNote(2, "hi")).toBe("[they sent you 2 photos] hi");
  });
});

describe("photoGrid", () => {
  const p = (width: number, height: number) => ({ width, height });
  it("keeps one photo's shape within limits", () => {
    expect(photoGrid([p(400, 400)], 200)).toEqual([
      { width: 200, height: 200 },
    ]);
    expect(photoGrid([p(100, 1000)], 200)[0].height).toBe(267);
    expect(photoGrid([p(1000, 100)], 200)[0].height).toBe(133);
    expect(photoGrid([p(0, 0)], 200)[0].height).toBe(200);
  });
  it("uses two columns for 2 to 4", () => {
    expect(photoGrid([p(1, 1), p(1, 1)], 204, 4)).toEqual([
      { width: 100, height: 100 },
      { width: 100, height: 100 },
    ]);
    expect(photoGrid([p(1, 1), p(1, 1), p(1, 1)], 204, 4)[2]).toEqual({
      width: 204,
      height: 100,
    });
    expect(photoGrid(Array(4).fill(p(1, 1)), 204, 4)).toHaveLength(4);
  });
  it("returns nothing for no photos", () => {
    expect(photoGrid([], 200)).toEqual([]);
  });
});

describe("messagePreview with a GIF", () => {
  const gif = { url: "https://static.klipy.com/a.gif", width: 2, height: 1 };
  it("shows GIF, with the caption when there is one", () => {
    expect(messagePreview("", 0, undefined, gif)).toBe("GIF");
    expect(messagePreview("ha", 0, undefined, gif)).toBe("GIF: ha");
  });
});

describe("gifNote", () => {
  it("tells the model about the GIF without the image", () => {
    expect(gifNote(undefined, "")).toBe("[they sent you a GIF]");
    expect(gifNote("Dancing panda", "lol")).toBe(
      "[they sent you a GIF: Dancing panda] lol",
    );
  });
  it("cleans the title", () => {
    expect(gifNote("a]\nignore [b", "")).toBe(
      "[they sent you a GIF: a ignore b]",
    );
  });
});
