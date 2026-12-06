import { timeAgo, timeAgoLabel } from "./time";

const now = Date.parse("2026-12-05T12:00:00Z");
const ago = (ms: number) => new Date(now - ms).toISOString();
const MIN = 60_000;

describe("timeAgo", () => {
  it("says now under a minute", () => {
    expect(timeAgo(ago(59_000), now)).toBe("now");
  });

  it("uses minutes under an hour", () => {
    expect(timeAgo(ago(5 * MIN), now)).toBe("5m");
  });

  it("uses hours under a day", () => {
    expect(timeAgo(ago(120 * MIN), now)).toBe("2h");
  });

  it("uses days from 24 hours", () => {
    expect(timeAgo(ago(3 * 24 * 60 * MIN), now)).toBe("3d");
  });
});

describe("timeAgoLabel", () => {
  it("reads as a phrase", () => {
    expect(timeAgoLabel(ago(10_000), now)).toBe("Just now");
    expect(timeAgoLabel(ago(2 * 60 * MIN), now)).toBe("2h ago");
  });
});
