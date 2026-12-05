import { defaultFilters, filtersActive, matchesFilters } from "./filters";
import type { DiscoveryPreferences, Panda } from "./types";

const panda = {
  age: 25,
  distanceKm: 10,
  interests: ["tea", "hiking"],
} as Panda;

const filters = (
  over: Partial<DiscoveryPreferences>,
): DiscoveryPreferences => ({
  ...defaultFilters,
  ...over,
});

describe("filtersActive", () => {
  it("is false for the defaults", () => {
    expect(filtersActive(defaultFilters)).toBe(false);
  });

  it.each([
    ["min age", { minAge: defaultFilters.minAge + 1 }],
    ["max age", { maxAge: defaultFilters.maxAge - 1 }],
    ["distance", { maxDistanceKm: 20 }],
    ["interests", { interests: ["tea"] }],
  ])("is true when %s changes", (_name, over) => {
    expect(filtersActive(filters(over))).toBe(true);
  });
});

describe("matchesFilters", () => {
  it("accepts a panda under the defaults", () => {
    expect(matchesFilters(panda, defaultFilters)).toBe(true);
  });

  it("includes the age range edges", () => {
    expect(matchesFilters(panda, filters({ minAge: 25, maxAge: 25 }))).toBe(
      true,
    );
  });

  it("rejects a panda below the min age", () => {
    expect(matchesFilters(panda, filters({ minAge: 26 }))).toBe(false);
  });

  it("rejects a panda above the max age", () => {
    expect(matchesFilters(panda, filters({ maxAge: 24 }))).toBe(false);
  });

  it("rejects a panda beyond the max distance", () => {
    expect(matchesFilters(panda, filters({ maxDistanceKm: 9 }))).toBe(false);
  });

  it("accepts a panda exactly at the max distance", () => {
    expect(matchesFilters(panda, filters({ maxDistanceKm: 10 }))).toBe(true);
  });

  it("ignores distance when it is null (any)", () => {
    const far = { ...panda, distanceKm: 9999 } as Panda;
    expect(matchesFilters(far, filters({ maxDistanceKm: null }))).toBe(true);
  });

  it("accepts when any one interest is shared", () => {
    expect(matchesFilters(panda, filters({ interests: ["gym", "tea"] }))).toBe(
      true,
    );
  });

  it("rejects when no interest is shared", () => {
    expect(matchesFilters(panda, filters({ interests: ["gym"] }))).toBe(false);
  });
});
