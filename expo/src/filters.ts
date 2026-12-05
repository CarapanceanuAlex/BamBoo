import { pandas } from "./data";
import type { Panda } from "./types";

export type DiscoverFilters = {
  minAge: number;
  maxAge: number;
  // null = any distance.
  maxDistanceKm: number | null;
  interests: string[];
};

export const ageBounds = {
  min: Math.min(...pandas.map((p) => p.age)),
  max: Math.max(...pandas.map((p) => p.age)),
};

export const distanceStepKm = 5;
// Matches the mock's 1 to 50 km scatter in api/index.ts.
export const maxDistanceBoundKm = 50;

export const defaultFilters: DiscoverFilters = {
  minAge: ageBounds.min,
  maxAge: ageBounds.max,
  maxDistanceKm: null,
  interests: [],
};

export function filtersActive(f: DiscoverFilters): boolean {
  return (
    f.minAge !== defaultFilters.minAge ||
    f.maxAge !== defaultFilters.maxAge ||
    f.maxDistanceKm !== defaultFilters.maxDistanceKm ||
    f.interests.length > 0
  );
}

export function matchesFilters(p: Panda, f: DiscoverFilters): boolean {
  return (
    p.age >= f.minAge &&
    p.age <= f.maxAge &&
    (f.maxDistanceKm === null || p.distanceKm <= f.maxDistanceKm) &&
    (f.interests.length === 0 ||
      p.interests.some((i) => f.interests.includes(i)))
  );
}
