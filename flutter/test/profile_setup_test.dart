import 'dart:io';

import 'package:bamboo/state/photos.dart';
import 'package:bamboo/widgets/pressable.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

Finder control(String label) =>
    find.byWidgetPredicate((w) => w is Pressable && w.label == label);

Future<void> tapShown(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

Finder field(String label) => find.byWidgetPredicate(
  (w) => w is Semantics && w.properties.label == label,
);

void main() {
  for (final (theme, large) in [
    ('light', false),
    ('dark', false),
    ('light', true),
  ]) {
    testWidgets('walks the five steps and saves ($theme, large: $large)', (
      tester,
    ) async {
      final dir = Directory.systemTemp.createTempSync('bamboo');
      addTearDown(() => dir.deleteSync(recursive: true));
      final file = File('${dir.path}/me.jpg')
        ..writeAsBytesSync([0xff, 0xd8, 0xff]);
      final backend = FakeBackend()..hasProfile = false;
      final sources = <ImageSource>[];
      await pumpApp(
        tester,
        auth: FakeAuth(stored: userId),
        api: fakeApi(backend.handle),
        preferences: appearance(theme: theme, large: large),
        picker: (source) async {
          sources.add(source);
          return file.path;
        },
        locator: () async => (
          coords: (lat: 1.0, lng: 2.0),
          placeName: 'Chengdu, China',
          note: null,
        ),
      );
      await logIn(tester);
      if (large) {
        tester.view.physicalSize = const Size(320, 568);
        await tester.pumpAndSettle();
      }
      Future<void> next() => tapShown(tester, find.text('Next'));
      Future<void> type(int index, String text) async {
        await tester.enterText(find.byType(TextField).at(index), text);
        await tester.pump();
      }

      expect(find.text('Step 1 of 5: Name & age'), findsOneWidget);
      await next();
      expect(find.text('Enter a name.'), findsOneWidget);
      expect(find.text('Enter an age from 18 to 99.'), findsOneWidget);
      await type(0, 'Bao');
      await type(1, '24');
      await next();

      await next();
      expect(find.text('Add at least one photo.'), findsOneWidget);
      await tapShown(tester, control('Add a photo'));
      await tapShown(tester, find.text('Choose from library'));
      await tapShown(tester, control('Add a photo'));
      await tapShown(tester, find.text('Take a photo'));
      expect(sources, [ImageSource.gallery, ImageSource.camera]);
      expect(find.textContaining('2/6 photos'), findsOneWidget);
      await tapShown(tester, control('Set photo 2 as main'));
      await tapShown(tester, control('Delete photo 2'));
      expect(find.text('Delete this photo?'), findsOneWidget);
      await tapShown(tester, find.text('Delete'));
      expect(find.textContaining('1/6 photos'), findsOneWidget);
      expect(control('Delete photo 1'), findsNothing);
      await next();

      await next();
      expect(find.text('Write a short bio.'), findsOneWidget);
      await type(0, 'Bamboo first.');
      await next();

      await next();
      expect(find.text('Pick at least 3 interests.'), findsOneWidget);
      for (final interest in ['Tea', 'Naps', 'Hiking']) {
        await type(0, interest);
        await tapShown(
          tester,
          find.byWidgetPredicate((w) => w is Pressable && w.label == interest),
        );
      }
      expect(find.text('3/5 picked'), findsOneWidget);
      await next();

      expect(find.text('Chengdu, China'), findsOneWidget);
      // The paywall that follows shines forever otherwise.
      stillMotion(tester);
      // Saving reads the photo from disk, which needs real async.
      await tester.ensureVisible(find.text('Start swiping'));
      await tester.runAsync(() async {
        await tester.tap(find.text('Start swiping'));
        for (
          var i = 0;
          i < 100 && !backend.calls.contains('PUT /me/profile');
          i++
        ) {
          await Future<void>.delayed(const Duration(milliseconds: 50));
          await tester.pump();
        }
        // The answer still has to reach the screen.
        await Future<void>.delayed(const Duration(milliseconds: 100));
      });
      await tester.pumpAndSettle();
      expect(backend.calls, contains('POST /me/photos'));
      expect(
        backend.sent('PUT /me/profile').body,
        contains('"coords":{"lat":1.0,"lng":2.0}'),
      );
      expect(find.text('Go further'), findsOneWidget);
      await tester.tap(find.text('Maybe later'));
      await tester.pumpAndSettle();
      expect(find.text('Ann, 25'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('keeps the form and shows why a save failed', (tester) async {
    final backend = FakeBackend()
      ..hasProfile = false
      ..on['PUT /me/profile'] = (_) async =>
          jsonResponse({'error': 'Name is taken.'}, 400);
    final dir = Directory.systemTemp.createTempSync('bamboo');
    addTearDown(() => dir.deleteSync(recursive: true));
    final file = File('${dir.path}/me.jpg')
      ..writeAsBytesSync([0xff, 0xd8, 0xff]);
    await pumpApp(
      tester,
      auth: FakeAuth(stored: userId),
      api: fakeApi(backend.handle),
      picker: (_) async => file.path,
      locator: () async =>
          (coords: null, placeName: null, note: 'Location is off.'),
    );
    await logIn(tester);
    Future<void> next() => tapShown(tester, find.text('Next'));
    await tester.enterText(find.byType(TextField).at(0), 'Bao');
    await tester.enterText(find.byType(TextField).at(1), '24');
    await next();
    await tapShown(tester, control('Add a photo'));
    await tapShown(tester, find.text('Choose from library'));
    await next();
    await tester.enterText(find.byType(TextField), 'Hi');
    await next();
    for (final interest in ['Tea', 'Naps', 'Hiking']) {
      await tester.enterText(find.byType(TextField), interest);
      await tester.pump();
      await tapShown(tester, control(interest));
    }
    await next();
    expect(find.text('Location is off.'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Delft');
    await tester.ensureVisible(find.text('Start swiping'));
    await tester.runAsync(() async {
      await tester.tap(find.text('Start swiping'));
      for (
        var i = 0;
        i < 100 && !backend.calls.contains('PUT /me/profile');
        i++
      ) {
        await Future<void>.delayed(const Duration(milliseconds: 50));
        await tester.pump();
      }
    });
    await tester.pumpAndSettle();
    expect(find.text('Name is taken.'), findsOneWidget);
    expect(find.text('Step 5 of 5: Location'), findsOneWidget);
    // The uploaded photo is removed again.
    expect(backend.calls, contains('DELETE /me/photos/up1'));
  });
}
