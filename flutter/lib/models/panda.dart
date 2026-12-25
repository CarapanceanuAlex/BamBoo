import '../logic/tiers.dart';
import 'photo.dart';

export 'photo.dart';

enum PandaKind { ai, user }

// Another profile as Discover sends it. Parsing throws FormatException on anything else.
class Panda {
  const Panda({
    required this.id,
    required this.kind,
    required this.name,
    required this.impostor,
    required this.age,
    required this.bio,
    required this.photos,
    required this.interests,
    required this.location,
    this.distanceKm,
    this.trait,
    this.status,
    this.tier,
    this.boosted = false,
  });

  factory Panda.fromJson(Object? json) {
    if (json
        case {
          'id': final String id,
          'kind': final String kind,
          'name': final String name,
          'species': final String species,
          'age': final num age,
          'bio': final String bio,
          'photos': final List<dynamic> photos,
          'interests': final List<dynamic> interests,
          'location': final String location,
        }
        when (kind == 'ai' || kind == 'user') &&
            (species == 'giant' || species == 'red') &&
            interests.every((interest) => interest is String)) {
      final map = json as Map;
      T? optional<T>(String key) {
        final value = map[key];
        if (value == null || value is T) return value as T?;
        throw FormatException('Invalid $key');
      }

      final status = switch (map['status']) {
        null => null,
        {'text': final String text, 'updatedAt': final String updatedAt} => (
          text: text,
          updatedAt: DateTime.parse(updatedAt),
        ),
        _ => throw const FormatException('Invalid status'),
      };
      final tierName = optional<String>('tier');
      final tier = TierId.values.asNameMap()[tierName];
      if (tierName != null && tier == null) {
        throw const FormatException('Invalid tier');
      }
      return Panda(
        id: id,
        kind: PandaKind.values.byName(kind),
        name: name,
        impostor: species == 'red',
        age: age.toInt(),
        bio: bio,
        photos: [for (final photo in photos) Photo.fromJson(photo)],
        interests: interests.cast<String>(),
        location: location,
        // The server sends 0 when either location is unknown.
        distanceKm: switch (optional<num>('distanceKm')) {
          0 => null,
          final km => km,
        },
        trait: optional<String>('trait'),
        status: status,
        tier: tier,
        boosted: optional<bool>('boosted') ?? false,
      );
    }
    throw const FormatException('Invalid panda');
  }

  final String id;
  final PandaKind kind;
  final String name;
  // Red pandas pose as giants; the species itself is never shown.
  final bool impostor;
  final int age;
  final String bio;
  // May be empty; the ink initial stands in.
  final List<Photo> photos;
  final List<String> interests;
  final String location;
  // Absent when the panda hides it.
  final num? distanceKm;
  final String? trait;
  final ({String text, DateTime updatedAt})? status;
  final TierId? tier;
  final bool boosted;

  Panda withPhotos(List<Photo> photos) => Panda(
    id: id,
    kind: kind,
    name: name,
    impostor: impostor,
    age: age,
    bio: bio,
    photos: photos,
    interests: interests,
    location: location,
    distanceKm: distanceKm,
    trait: trait,
    status: status,
    tier: tier,
    boosted: boosted,
  );
}
