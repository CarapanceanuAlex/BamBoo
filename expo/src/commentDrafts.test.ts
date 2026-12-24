import { isRetry, type CommentDraft } from "./commentDrafts";

const draft = (fields: Partial<CommentDraft>): CommentDraft => ({
  text: "",
  gif: null,
  gift: null,
  replyingTo: null,
  ...fields,
});

describe("isRetry", () => {
  it("knows the same comment, however it is spaced", () => {
    expect(isRetry(draft({ text: "hi" }), draft({ text: " hi " }))).toBe(true);
    expect(isRetry(draft({ text: "hi" }), draft({ text: "hey" }))).toBe(false);
  });

  it("never charges a second gift, whatever changed", () => {
    const five = draft({ text: "hi", gift: { kind: "bamboo", count: 5 } });
    const four = draft({ text: "yo", gift: { kind: "bamboo", count: 4 } });
    expect(isRetry(five, four)).toBe(true);
  });

  it("sees a gift added or removed as a new comment", () => {
    const gift = draft({ text: "hi", gift: { kind: "bamboo", count: 5 } });
    expect(isRetry(gift, draft({ text: "hi" }))).toBe(false);
    expect(isRetry(draft({ text: "hi" }), gift)).toBe(false);
  });
});
