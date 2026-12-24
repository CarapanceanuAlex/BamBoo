import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';

import '../models/user.dart';

export 'package:geocoding/geocoding.dart' show Placemark;

// A position and "City, Country" when known; a note says what went wrong.
typedef Fix = ({Coords? coords, String? placeName, String? note});

// Null when the user does not allow it.
Future<Coords?> _devicePosition() async {
  var permission = await Geolocator.checkPermission();
  if (permission == LocationPermission.denied) {
    permission = await Geolocator.requestPermission();
  }
  if (permission != LocationPermission.whileInUse &&
      permission != LocationPermission.always) {
    return null;
  }
  final here = await Geolocator.getCurrentPosition(
    locationSettings: const LocationSettings(
      accuracy: LocationAccuracy.medium,
      timeLimit: Duration(seconds: 15),
    ),
  );
  return (lat: here.latitude, lng: here.longitude);
}

Future<List<Placemark>> _devicePlacemarks(Coords here) =>
    Geocoding().placemarkFromCoordinates(here.lat, here.lng);

String? _filled(String? value) =>
    value == null || value.trim().isEmpty ? null : value.trim();

// The only position lookup; never throws.
Future<Fix> findMe({
  Future<Coords?> Function() position = _devicePosition,
  Future<List<Placemark>> Function(Coords) placemarks = _devicePlacemarks,
  Duration lookupTimeout = const Duration(seconds: 8),
}) async {
  Fix failed(String note) => (coords: null, placeName: null, note: note);
  final Coords? here;
  try {
    here = await position();
  } catch (_) {
    return failed('Could not find you. Type your city instead.');
  }
  if (here == null) return failed('Location is off. Type your city instead.');
  var name = '';
  try {
    final place = (await placemarks(here).timeout(lookupTimeout)).firstOrNull;
    final city =
        _filled(place?.locality) ??
        _filled(place?.subAdministrativeArea) ??
        _filled(place?.administrativeArea);
    name = [city, _filled(place?.country)].nonNulls.join(', ');
  } catch (_) {
    // The position is still worth keeping; the city is typed instead.
  }
  return name.isEmpty
      ? (
          coords: here,
          placeName: null,
          note: 'Found you, but not your city. Type it in.',
        )
      : (coords: here, placeName: name, note: null);
}

final locatorProvider = Provider<Future<Fix> Function()>((ref) => findMe);
