import { base64Bytes, messagePreview, photoGrid } from "./chatPhotos";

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
