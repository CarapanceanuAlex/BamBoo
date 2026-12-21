import type { DiscoveryPreferences, Panda } from "./types";

// Same range the backend accepts (users.age and the preferences check).
export const ageBounds = { min: 18, max: 99 };

export const distanceStepKm = 5;
export const maxDistanceBoundKm = 50;

export const defaultFilters: DiscoveryPreferences = {
  minAge: ageBounds.min,
  maxAge: ageBounds.max,
  maxDistanceKm: null,
  interests: [],
};

export function filtersActive(f: DiscoveryPreferences): boolean {
  return (
    f.minAge !== defaultFilters.minAge ||
    f.maxAge !== defaultFilters.maxAge ||
    f.maxDistanceKm !== defaultFilters.maxDistanceKm ||
    f.interests.length > 0
  );
}

export function matchesFilters(p: Panda, f: DiscoveryPreferences): boolean {
  return (
    p.age >= f.minAge &&
    p.age <= f.maxAge &&
    // A hidden distance never filters a panda out.
    (f.maxDistanceKm === null ||
      p.distanceKm === undefined ||
      p.distanceKm <= f.maxDistanceKm) &&
    (f.interests.length === 0 ||
      p.interests.some((i) => f.interests.includes(i)))
  );
}
