import 'dart:math';

import '../models/panda.dart';
import '../models/preferences.dart';
import 'profile.dart' as age_range;

const distanceStepKm = 5;
const maxDistanceBoundKm = 50;

const defaultFilters = DiscoveryPreferences(
  minAge: age_range.minAge,
  maxAge: age_range.maxAge,
  maxDistanceKm: null,
  interests: [],
);

bool filtersActive(DiscoveryPreferences f) =>
    f.minAge != defaultFilters.minAge ||
    f.maxAge != defaultFilters.maxAge ||
    f.maxDistanceKm != defaultFilters.maxDistanceKm ||
    f.interests.isNotEmpty;

// The filter sheet's steppers: the two ages never cross or leave the accepted range.
DiscoveryPreferences stepMinAge(DiscoveryPreferences f, int by) =>
    f.copyWith(minAge: min(f.maxAge, max(age_range.minAge, f.minAge + by)));

DiscoveryPreferences stepMaxAge(DiscoveryPreferences f, int by) =>
    f.copyWith(maxAge: max(f.minAge, min(age_range.maxAge, f.maxAge + by)));

// "Any" (null) sits above the largest distance.
DiscoveryPreferences stepDistance(DiscoveryPreferences f, {required bool up}) {
  final km = f.maxDistanceKm;
  final next = km == null
      ? (up ? null : maxDistanceBoundKm)
      : up
      ? (km + distanceStepKm > maxDistanceBoundKm ? null : km + distanceStepKm)
      : max(distanceStepKm, km - distanceStepKm);
  return f.copyWith(maxDistanceKm: () => next);
}

bool matchesFilters(Panda p, DiscoveryPreferences f) {
  final farthest = f.maxDistanceKm;
  final distance = p.distanceKm;
  return p.age >= f.minAge &&
      p.age <= f.maxAge &&
      // A hidden distance never filters a panda out.
      (farthest == null || distance == null || distance <= farthest) &&
      (f.interests.isEmpty || p.interests.any(f.interests.contains));
}
