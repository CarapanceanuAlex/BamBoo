import {
  customEmojis,
  emojiStandIns,
  splitEmojiTokens,
  standInsToTokens,
  type EmojiName,
} from "./emojis";

const names = Object.keys(customEmojis) as EmojiName[];

describe("splitEmojiTokens", () => {
  it("turns a known token into an emoji part", () => {
    expect(splitEmojiTokens("hi :happy: there")).toEqual([
      { type: "text", value: "hi " },
      { type: "emoji", name: "happy" },
      { type: "text", value: " there" },
    ]);
  });

  it("keeps an unknown token as plain text", () => {
    expect(splitEmojiTokens("a :nope: b")).toEqual([
      { type: "text", value: "a :nope: b" },
    ]);
  });

  it("retries from the closing colon for ':p:inlove:'", () => {
    expect(splitEmojiTokens(":p:inlove:")).toEqual([
      { type: "text", value: ":p" },
      { type: "emoji", name: "inlove" },
    ]);
  });

  it("returns no parts for an empty string", () => {
    expect(splitEmojiTokens("")).toEqual([]);
  });
});

describe("standInsToTokens", () => {
  it.each(names)("turns the stand-in for %s back into its token", (name) => {
    expect(standInsToTokens(emojiStandIns[name])).toBe(`:${name}:`);
  });

  it("keeps joined emojis that contain a stand-in whole", () => {
    const exhaling = "\u{1F62E}\u200D\u{1F4A8}";
    const dizzy = "\u{1F635}\u200D\u{1F4AB}";
    expect(standInsToTokens(`${exhaling}😮${dizzy}`)).toBe(
      `${exhaling}:surprised:${dizzy}`,
    );
  });

  it("swallows the show-as-emoji selector some keyboards add", () => {
    expect(standInsToTokens("🙂\uFE0F!")).toBe(":slight_smile:!");
  });

  it("has a unique stand-in per emoji", () => {
    const values = Object.values(emojiStandIns);
    expect(new Set(values).size).toBe(values.length);
  });

  it("has a stand-in for every emoji", () => {
    expect(Object.keys(emojiStandIns).sort()).toEqual([...names].sort());
  });
});
