import { pandas } from "./data";
import type { Panda } from "./types";

export type DiscoverFilters = {
  species: "both" | Panda["species"];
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
// Rounded up so the largest distance in the data is still reachable.
export const maxDistanceBoundKm =
  Math.ceil(Math.max(...pandas.map((p) => p.distanceKm)) / distanceStepKm) *
  distanceStepKm;

export const allInterests = [
  ...new Set(pandas.flatMap((p) => p.interests)),
].sort();

export const defaultFilters: DiscoverFilters = {
  species: "both",
  minAge: ageBounds.min,
  maxAge: ageBounds.max,
  maxDistanceKm: null,
  interests: [],
};

export function filtersActive(f: DiscoverFilters): boolean {
  return (
    f.species !== defaultFilters.species ||
    f.minAge !== defaultFilters.minAge ||
    f.maxAge !== defaultFilters.maxAge ||
    f.maxDistanceKm !== defaultFilters.maxDistanceKm ||
    f.interests.length > 0
  );
}

export function matchesFilters(p: Panda, f: DiscoverFilters): boolean {
  return (
    (f.species === "both" || p.species === f.species) &&
    p.age >= f.minAge &&
    p.age <= f.maxAge &&
    (f.maxDistanceKm === null || p.distanceKm <= f.maxDistanceKm) &&
    (f.interests.length === 0 ||
      p.interests.some((i) => f.interests.includes(i)))
  );
}
