import 'photo.dart';

export 'photo.dart';

// The shapes of GET /me. Parsing throws FormatException on anything else.
typedef Coords = ({double lat, double lng});

// The user's own Notes status.
typedef MyStatus = ({String text, DateTime updatedAt});

class UserProfile {
  const UserProfile({
    required this.name,
    required this.age,
    required this.bio,
    required this.photos,
    required this.interests,
    required this.location,
    this.coords,
  });

  UserProfile copyWith({String? name, String? bio, List<Photo>? photos}) =>
      UserProfile(
        name: name ?? this.name,
        age: age,
        bio: bio ?? this.bio,
        photos: photos ?? this.photos,
        interests: interests,
        location: location,
        coords: coords,
      );

  factory UserProfile.fromJson(Object? json) {
    if (json
        case {
          'name': final String name,
          'age': final num age,
          'bio': final String bio,
          'photos': final List<dynamic> photos,
          'interests': final List<dynamic> interests,
          'location': final String location,
          'species': 'giant',
        }
        when interests.every((interest) => interest is String)) {
      final coords = switch ((json as Map)['coords']) {
        null => null,
        {'lat': final num lat, 'lng': final num lng} => (
          lat: lat.toDouble(),
          lng: lng.toDouble(),
        ),
        _ => throw const FormatException('Invalid coords'),
      };
      return UserProfile(
        name: name,
        age: age.toInt(),
        bio: bio,
        photos: [for (final photo in photos) Photo.userFromJson(photo)],
        interests: interests.cast<String>(),
        location: location,
        coords: coords,
      );
    }
    throw const FormatException('Invalid profile');
  }

  final String name;
  final int age;
  final String bio;
  final List<Photo> photos;
  final List<String> interests;
  final String location;
  final Coords? coords;

  // No species: every user is a giant panda, the server sets it.
  Map<String, Object?> toJson() => {
    'name': name,
    'age': age,
    'bio': bio,
    'photos': [for (final photo in photos) photo.toUserJson()],
    'interests': interests,
    'location': location,
    if (coords case final coords?)
      'coords': {'lat': coords.lat, 'lng': coords.lng},
  };
}

class User {
  const User({required this.id, required this.email, this.profile});

  factory User.fromJson(Object? json) {
    if (json case {'id': final String id, 'email': final String email}
        when (json as Map).containsKey('profile')) {
      final profile = json['profile'];
      return User(
        id: id,
        email: email,
        profile: profile == null ? null : UserProfile.fromJson(profile),
      );
    }
    throw const FormatException('Invalid user');
  }

  final String id;
  final String email;
  // Null until the profile setup is done.
  final UserProfile? profile;
}
