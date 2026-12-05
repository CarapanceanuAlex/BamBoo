import { pandas } from "./data";
import {
  getInterests,
  interestCategories,
  interestLabels,
  interests,
  MAX_INTERESTS,
  MIN_INTERESTS,
  sharedFirst,
} from "./interests";

const validIds = new Set(interests.map((i) => i.id));

describe("interests list", () => {
  it("has unique ids", () => {
    expect(validIds.size).toBe(interests.length);
  });

  it("uses every category at least once", () => {
    for (const category of interestCategories) {
      expect(interests.some((i) => i.category === category)).toBe(true);
    }
  });

  it("only uses listed categories", () => {
    for (const i of interests) expect(interestCategories).toContain(i.category);
  });
});

describe("sharedFirst", () => {
  it("puts shared interests first", () => {
    expect(sharedFirst(["a", "b", "c", "d"], ["c", "b"])).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
  });

  it("keeps the original order inside each group", () => {
    expect(sharedFirst(["d", "c", "b", "a"], ["a", "c"])).toEqual([
      "c",
      "a",
      "d",
      "b",
    ]);
  });

  it("does not change the input array", () => {
    const ids = ["a", "b"];
    sharedFirst(ids, ["b"]);
    expect(ids).toEqual(["a", "b"]);
  });
});

describe("interestLabels / getInterests", () => {
  it("maps ids to labels", () => {
    expect(interestLabels(["tea", "hiking"])).toEqual(["Tea", "Hiking"]);
  });

  it("skips unknown ids", () => {
    expect(getInterests(["tea", "nope"]).map((i) => i.id)).toEqual(["tea"]);
  });
});

describe("mock pandas", () => {
  it.each(pandas.map((p) => [p.id, p] as const))(
    "%s has %i-%i valid interests",
    (_id, panda) => {
      expect(panda.interests.length).toBeGreaterThanOrEqual(MIN_INTERESTS);
      expect(panda.interests.length).toBeLessThanOrEqual(MAX_INTERESTS);
      for (const id of panda.interests) expect(validIds.has(id)).toBe(true);
    },
  );
});
