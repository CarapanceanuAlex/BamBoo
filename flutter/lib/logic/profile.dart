import 'interests.dart';

// The age range the backend accepts, for profiles and for filters.
const minAge = 18;
const maxAge = 99;

const nameMaxLength = 30;
const bioMaxLength = 200;
const locationMaxLength = 40;
const statusMaxLength = 60;
const maxPhotos = 6;

enum ProfileField { name, age, photos, bio, interests, location }

String? nameProblem(String name) =>
    name.trim().isEmpty ? 'Enter a name.' : null;

String? bioProblem(String bio) =>
    bio.trim().isEmpty ? 'Write a short bio.' : null;

// The message to show under a field, or null when it is fine.
String? profileProblem(
  ProfileField field, {
  required String name,
  required String age,
  required int photos,
  required String bio,
  required int interests,
  required String location,
}) {
  final years = int.tryParse(age.trim());
  return switch (field) {
    ProfileField.name => nameProblem(name),
    ProfileField.age =>
      years != null && years >= minAge && years <= maxAge
          ? null
          : 'Enter an age from $minAge to $maxAge.',
    ProfileField.photos => photos > 0 ? null : 'Add at least one photo.',
    ProfileField.bio => bioProblem(bio),
    ProfileField.interests =>
      interests >= minInterests
          ? null
          : 'Pick at least $minInterests interests.',
    ProfileField.location =>
      location.trim().isEmpty ? 'Enter a location.' : null,
  };
}
