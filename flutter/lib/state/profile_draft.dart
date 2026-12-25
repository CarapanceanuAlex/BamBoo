import 'package:flutter/widgets.dart';

import '../logic/profile.dart';
import '../logic/text.dart';
import '../models/user.dart';
import 'location.dart';

// Field state and validation shared by the setup steps and the Edit profile form.
class ProfileDraft extends ChangeNotifier {
  ProfileDraft(this._locate, [UserProfile? initial]) {
    if (initial == null) return;
    name.text = initial.name;
    age.text = '${initial.age}';
    bio.text = initial.bio;
    location.text = initial.location;
    _interests = initial.interests;
    _photos = initial.photos;
    _coords = initial.coords;
  }

  final Future<Fix> Function() _locate;

  final name = TextEditingController();
  final age = TextEditingController();
  final bio = TextEditingController();
  final location = TextEditingController();
  List<String> _interests = [];
  List<Photo> _photos = [];
  Coords? _coords;
  // Coords found without a city name stay, because the city has to be typed for them.
  bool _coordsNeedCity = false;
  bool _locating = false;
  String _locationNote = '';
  // Set once the user types a city, so the setup prefill cannot overwrite it.
  bool _typed = false;
  bool _disposed = false;
  Map<ProfileField, String> _errors = {};
  String _formError = '';

  List<String> get interests => _interests;
  List<Photo> get photos => _photos;
  bool get locating => _locating;
  String get locationNote => _locationNote;
  String get formError => _formError;
  String? error(ProfileField field) => _errors[field];

  set interests(List<String> value) {
    _interests = value;
    notifyListeners();
  }

  void updatePhotos(List<Photo> Function(List<Photo>) update) {
    if (_disposed) return;
    _photos = update(_photos);
    notifyListeners();
  }

  void cityTyped() {
    _typed = true;
    // Other coords would no longer match the typed city; distances fall back until the next locate.
    if (!_coordsNeedCity) _coords = null;
  }

  // auto: the setup prefill, which yields to anything the user already typed.
  Future<void> locate({required bool auto}) async {
    if (_locating) return;
    _locating = true;
    _locationNote = '';
    notifyListeners();
    final fix = await _locate();
    if (_disposed) return;
    _locating = false;
    _locationNote = fix.note ?? '';
    final place = fix.placeName;
    if (place == null) {
      if (fix.coords != null) {
        _coords = fix.coords;
        _coordsNeedCity = true;
      }
    } else if (!auto || !_typed) {
      _coords = fix.coords;
      _coordsNeedCity = false;
      location.text = limitRunes(place, locationMaxLength);
    }
    notifyListeners();
  }

  // Shows and returns whether the given fields are valid.
  bool validate(List<ProfileField> fields) {
    _errors = {
      for (final field in fields)
        field: ?profileProblem(
          field,
          name: name.text,
          age: age.text,
          photos: _photos.length,
          bio: bio.text,
          interests: _interests.length,
          location: location.text,
        ),
    };
    _formError = '';
    notifyListeners();
    return _errors.isEmpty;
  }

  void fail(String message) {
    if (_disposed) return;
    _errors = {};
    _formError = message;
    notifyListeners();
  }

  // Only after validate.
  UserProfile toProfile() => UserProfile(
    name: name.text.trim(),
    age: int.parse(age.text.trim()),
    bio: bio.text.trim(),
    interests: _interests,
    location: location.text.trim(),
    coords: _coords,
    photos: _photos,
  );

  @override
  void dispose() {
    _disposed = true;
    for (final controller in [name, age, bio, location]) {
      controller.dispose();
    }
    super.dispose();
  }
}
