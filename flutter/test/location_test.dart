import 'package:bamboo/state/location.dart';
import 'package:bamboo/state/profile_draft.dart';
import 'package:flutter_test/flutter_test.dart';

const here = (lat: 52.0, lng: 4.0);

Future<Fix> find(
  Future<List<Placemark>> Function() places, {
  bool allowed = true,
}) => findMe(
  position: () async => allowed ? here : null,
  placemarks: (_) => places(),
  lookupTimeout: const Duration(milliseconds: 10),
);

const typeIt = 'Found you, but not your city. Type it in.';

void main() {
  test('names the city and country', () async {
    final fix = await find(
      () async => [
        const Placemark(locality: 'Utrecht', country: 'Netherlands'),
      ],
    );
    expect(fix, (coords: here, placeName: 'Utrecht, Netherlands', note: null));
  });

  test('falls back to subregion, then region', () async {
    Future<String?> name(Placemark place) async =>
        (await find(() async => [place])).placeName;
    expect(
      await name(
        const Placemark(
          locality: '',
          subAdministrativeArea: 'Sticht',
          administrativeArea: 'Utrecht',
        ),
      ),
      'Sticht',
    );
    expect(
      await name(
        const Placemark(
          locality: '',
          subAdministrativeArea: '',
          administrativeArea: 'Utrecht',
          country: 'Netherlands',
        ),
      ),
      'Utrecht, Netherlands',
    );
  });

  test('keeps the coords when the lookup gives nothing', () async {
    for (final places in <Future<List<Placemark>> Function()>[
      () async => throw Exception('no geocoder'),
      () async => [],
      () => Future.delayed(const Duration(milliseconds: 50), () => []),
    ]) {
      expect(await find(places), (coords: here, placeName: null, note: typeIt));
    }
  });

  test('says when location is off or fails', () async {
    expect(
      (await find(() async => [], allowed: false)).note,
      'Location is off. Type your city instead.',
    );
    final failed = await findMe(position: () async => throw Exception('gps'));
    expect(failed.note, 'Could not find you. Type your city instead.');
    expect(failed.coords, isNull);
  });

  group('draft', () {
    const named = (coords: here, placeName: 'Utrecht', note: null);
    const unnamed = (coords: here, placeName: null, note: typeIt);

    ProfileDraft draft(Fix fix) {
      final result = ProfileDraft(() async => fix);
      addTearDown(result.dispose);
      result.age.text = '24';
      return result;
    }

    void type(ProfileDraft d, String city) {
      d.location.text = city;
      d.cityTyped();
    }

    test('the setup prefill never overwrites a typed city', () async {
      final d = draft(named);
      final locating = d.locate(auto: true);
      type(d, 'Delft');
      await locating;
      expect(d.location.text, 'Delft');
      expect(d.toProfile().coords, isNull);
      await d.locate(auto: false);
      expect(d.location.text, 'Utrecht');
      expect(d.toProfile().coords, here);
    });

    test('typing drops the coords of a named city', () async {
      final d = draft(named);
      await d.locate(auto: true);
      type(d, 'Delft');
      expect(d.toProfile().coords, isNull);
    });

    test('typing keeps coords that came without a city', () async {
      final d = draft(unnamed);
      await d.locate(auto: true);
      expect(d.locationNote, typeIt);
      type(d, 'D');
      type(d, 'Delft');
      expect(d.toProfile().coords, here);
    });

    test('coords without a city survive typing during the lookup', () async {
      final d = draft(unnamed);
      final locating = d.locate(auto: true);
      type(d, 'Delft');
      await locating;
      expect(d.toProfile().coords, here);
    });
  });
}
