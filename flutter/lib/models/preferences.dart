// The saved discovery filters (GET/PUT /me/preferences).
class DiscoveryPreferences {
  const DiscoveryPreferences({
    required this.minAge,
    required this.maxAge,
    required this.maxDistanceKm,
    required this.interests,
  });

  factory DiscoveryPreferences.fromJson(Object? json) {
    if (json
        case {
          'minAge': final int minAge,
          'maxAge': final int maxAge,
          'maxDistanceKm': final Object? distance,
          'interests': final List<dynamic> interests,
        }
        when (distance == null || distance is int) &&
            interests.every((interest) => interest is String)) {
      return DiscoveryPreferences(
        minAge: minAge,
        maxAge: maxAge,
        maxDistanceKm: distance as int?,
        interests: interests.cast<String>(),
      );
    }
    throw const FormatException('Invalid preferences');
  }

  final int minAge;
  final int maxAge;
  // Null = any distance.
  final int? maxDistanceKm;
  final List<String> interests;

  Map<String, Object?> toJson() => {
    'minAge': minAge,
    'maxAge': maxAge,
    'maxDistanceKm': maxDistanceKm,
    'interests': interests,
  };

  // A function for the distance, because null is one of its values.
  DiscoveryPreferences copyWith({
    int? minAge,
    int? maxAge,
    int? Function()? maxDistanceKm,
    List<String>? interests,
  }) => DiscoveryPreferences(
    minAge: minAge ?? this.minAge,
    maxAge: maxAge ?? this.maxAge,
    maxDistanceKm: maxDistanceKm == null ? this.maxDistanceKm : maxDistanceKm(),
    interests: interests ?? this.interests,
  );
}
