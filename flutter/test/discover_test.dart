import 'dart:async';

import 'package:bamboo/widgets/panda_card.dart';
import 'package:bamboo/widgets/pressable.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

Finder control(String label) =>
    find.byWidgetPredicate((w) => w is Pressable && w.label == label);

Future<void> open(
  WidgetTester tester,
  FakeBackend backend, {
  Map<String, Object> preferences = const {},
  bool settle = true,
}) async {
  await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: preferences,
  );
  await logIn(tester, settle: settle);
}

Future<void> press(WidgetTester tester, String label) async {
  await tester.tap(control(label));
  await tester.pumpAndSettle();
}

// The top card is the last one built.
Finder topName(String name) =>
    find.descendant(of: find.byType(PandaCard).last, matching: find.text(name));

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  for (final theme in ['light', 'dark']) {
    group(theme, () {
      testWidgets('swipes by drag in three directions', (tester) async {
        backend.pandas.add(pandaBody('d', 'Dot'));
        await open(tester, backend, preferences: appearance(theme: theme));
        expect(topName('Ann, 25'), findsOneWidget);

        Future<void> drag(Offset by) async {
          await tester.drag(find.byType(PandaCard).last, by);
          await tester.pumpAndSettle();
        }

        await drag(const Offset(60, 0));
        expect(backend.calls, isNot(contains('POST /discover/a/like')));
        expect(topName('Ann, 25'), findsOneWidget);
        await drag(const Offset(250, 0));
        expect(backend.calls, contains('POST /discover/a/like'));
        await drag(const Offset(-250, 0));
        expect(backend.calls, contains('POST /discover/b/pass'));
        await drag(const Offset(0, -300));
        expect(
          backend.sent('POST /discover/c/like').body,
          '{"superLike":true}',
        );
        expect(topName('Dot, 25'), findsOneWidget);
        expect(tester.takeException(), isNull);
      });

      testWidgets('swipes by button and undoes one step', (tester) async {
        await open(tester, backend, preferences: appearance(theme: theme));
        await press(tester, 'Pass on Ann');
        expect(backend.calls, contains('POST /discover/a/pass'));
        expect(topName('Ben, 25'), findsOneWidget);
        await press(tester, 'Undo last swipe, 1 left today');
        expect(backend.calls, contains('POST /discover/a/undo'));
        expect(topName('Ann, 25'), findsOneWidget);
        expect(
          tester
              .widget<Pressable>(control('Undo last swipe, 1 left today'))
              .onTap,
          isNull,
        );
      });

      testWidgets('announces a match', (tester) async {
        backend.on['POST /discover/a/like'] = (_) async =>
            jsonResponse(matchBody('a'));
        await open(tester, backend, preferences: appearance(theme: theme));
        await press(tester, 'Like Ann');
        expect(find.text("It's a match!"), findsOneWidget);
        expect(find.text('You and Ann like each other.'), findsOneWidget);
        await tester.tap(find.text('Keep swiping'));
        await tester.pumpAndSettle();
        expect(find.text("It's a match!"), findsNothing);
        expect(topName('Ben, 25'), findsOneWidget);
      });

      testWidgets('opens the paywall at the limit', (tester) async {
        stillMotion(tester);
        backend.likes = 50;
        await open(tester, backend, preferences: appearance(theme: theme));
        await press(tester, 'Like Ann');
        expect(find.text('Go further'), findsOneWidget);
        expect(backend.calls, isNot(contains('POST /discover/a/like')));
        await press(tester, 'Back');
        expect(topName('Ann, 25'), findsOneWidget);
      });

      testWidgets('shows an empty deck and starts over', (tester) async {
        backend.pandas = [pandaBody('a', 'Ann')];
        await open(tester, backend, preferences: appearance(theme: theme));
        await press(tester, 'Pass on Ann');
        expect(find.text('No more pandas nearby'), findsOneWidget);
        await tester.tap(find.text('Start over'));
        await tester.pumpAndSettle();
        expect(topName('Ann, 25'), findsOneWidget);
      });

      testWidgets('retries after an error', (tester) async {
        var up = false;
        backend.on['GET /discover'] = (_) async => up
            ? jsonResponse(backend.pandas)
            : jsonResponse({'error': 'down'}, 500);
        await open(tester, backend, preferences: appearance(theme: theme));
        expect(find.text('Profiles could not be loaded.'), findsOneWidget);
        up = true;
        await tester.tap(find.text('Try again'));
        await tester.pumpAndSettle();
        expect(topName('Ann, 25'), findsOneWidget);
      });
    });
  }

  testWidgets('brings the card back after a failed like', (tester) async {
    backend.on['POST /discover/a/like'] = (_) async =>
        jsonResponse({'error': 'Try later.'}, 500);
    await open(tester, backend);
    await press(tester, 'Like Ann');
    expect(find.text('Try later.'), findsOneWidget);
    expect(topName('Ann, 25'), findsOneWidget);
    // And it can be swiped again.
    await press(tester, 'Pass on Ann');
    expect(topName('Ben, 25'), findsOneWidget);
  });

  // A card comes back on top while the next one is still flying off.
  for (final byDrag in [false, true]) {
    for (final undo in [false, true]) {
      for (final after in [100, 200]) {
        testWidgets(
          'a card returning mid-flight rests centred '
          '(${undo ? 'undo' : 'failed like'}, ${byDrag ? 'drag' : 'button'}, $after ms)',
          (tester) async {
            final answer = Completer<http.Response>();
            backend.on['POST /discover/a/like'] = (_) => answer.future;
            await open(tester, backend);
            final home = tester.getRect(find.byType(PandaCard).last);
            if (undo) {
              await press(tester, 'Pass on Ann');
            } else {
              await press(tester, 'Like Ann');
            }

            if (byDrag) {
              await tester.drag(
                find.byType(PandaCard).last,
                const Offset(-250, 0),
              );
            } else {
              await tester.tap(control('Pass on Ben'));
            }
            await tester.pump();
            await tester.pump(Duration(milliseconds: after));
            if (undo) {
              await tester.tap(control('Undo last swipe, 1 left today'));
            } else {
              answer.complete(jsonResponse({'error': 'Try later.'}, 500));
            }
            await tester.pumpAndSettle();

            expect(topName('Ann, 25'), findsOneWidget);
            expect(
              tester.getRect(find.byType(PandaCard).last),
              rectMoreOrLessEquals(home, epsilon: 0.5),
            );
            // A small drag is not a swipe.
            backend.requests.clear();
            await tester.drag(find.byType(PandaCard).last, const Offset(40, 0));
            await tester.pumpAndSettle();
            expect(backend.calls, isEmpty);
            expect(
              tester.getRect(find.byType(PandaCard).last),
              rectMoreOrLessEquals(home, epsilon: 0.5),
            );
          },
        );
      }
    }
  }

  testWidgets('a match fits at the largest sizes', (tester) async {
    backend.on['POST /discover/a/like'] = (_) async =>
        jsonResponse(matchBody('a', superLike: true));
    await open(tester, backend, preferences: appearance(large: true));
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
    await press(tester, 'Like Ann');
    expect(find.text('Super match!'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.ensureVisible(find.text('Send a message'));
    await tester.tap(find.text('Send a message'));
    await tester.pumpAndSettle();
    expect(find.text('Chat'), findsWidgets);
  });

  testWidgets('shows a loading state', (tester) async {
    final answer = Completer<http.Response>();
    backend.on['GET /discover'] = (_) => answer.future;
    // The spinner never settles.
    await open(tester, backend, settle: false);
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    answer.complete(jsonResponse(backend.pandas));
    await tester.pumpAndSettle();
    expect(topName('Ann, 25'), findsOneWidget);
  });

  testWidgets('clears filters that hide everyone', (tester) async {
    backend.preferences = {...backend.preferences, 'minAge': 40};
    await open(tester, backend);
    expect(find.text('No pandas match your filters'), findsOneWidget);
    expect(control('Filters, active'), findsOneWidget);
    await tester.tap(find.text('Clear filters'));
    await tester.pumpAndSettle();
    expect(topName('Ann, 25'), findsOneWidget);
    expect(backend.calls, contains('PUT /me/preferences'));
  });

  testWidgets('applies the filter sheet', (tester) async {
    await open(tester, backend);
    await press(tester, 'Filters');
    await press(tester, 'Increase Min age');
    await press(tester, 'Decrease Max distance');
    expect(find.text('50 km'), findsOneWidget);
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(
      backend.sent('PUT /me/preferences').body,
      contains('"minAge":19,"maxAge":99,"maxDistanceKm":50'),
    );
  });

  testWidgets('filter actions stay in view while the fields scroll', (
    tester,
  ) async {
    await open(tester, backend);
    await press(tester, 'Filters');
    final apply = find.text('Apply');
    expect(apply.hitTestable(), findsOneWidget);
    final before = tester.getCenter(apply);
    await tester.drag(find.text('Min age'), const Offset(0, -200));
    await tester.pumpAndSettle();
    expect(tester.getCenter(apply), before);
  });

  testWidgets('saves a change of age alone', (tester) async {
    await open(tester, backend);
    await press(tester, 'Filters');
    await press(tester, 'Increase Min age');
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(
      backend.sent('PUT /me/preferences').body,
      contains('"interests":[]'),
    );
    expect(control('Filters, active'), findsOneWidget);
    expect(find.textContaining('Pick at most'), findsNothing);
  });

  testWidgets('the filter sheet caps the interests at five', (tester) async {
    await open(tester, backend);
    await press(tester, 'Filters');
    for (final label in ['Tea', 'Cooking', 'Baking', 'Snacks', 'Fruit']) {
      await tester.ensureVisible(control(label));
      await tester.pumpAndSettle();
      await press(tester, label);
    }
    expect(find.text('5/5 picked'), findsOneWidget);
    expect(tester.widget<Pressable>(control('Coffee')).onTap, isNull);
  });

  testWidgets('a refused swipe follows the limit as it is now', (tester) async {
    // As after a sleep past midnight: the counters start over without a rebuild.
    backend
      ..likes = 50
      ..resetsIn = const Duration(seconds: 1);
    await open(tester, backend);
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 1100)),
    );
    await press(tester, 'Like Ann');
    expect(backend.calls, contains('POST /discover/a/like'));
  });

  testWidgets('reads the plan again when the app resumes', (tester) async {
    await open(tester, backend);
    backend.requests.clear();
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pumpAndSettle();
    expect(
      backend.calls,
      containsAll(['GET /me/subscription', 'GET /me/wallet']),
    );
  });

  testWidgets('shows whole kilometres', (tester) async {
    final semantics = tester.ensureSemantics();
    backend.pandas = [
      pandaBody('a', 'Ann', distanceKm: 0.4),
      pandaBody('b', 'Ben', distanceKm: 3.6789),
    ];
    await open(tester, backend);
    expect(find.text('Less than 1 km away · Chengdu, China'), findsOneWidget);
    expect(find.text('4 km away · Chengdu, China'), findsOneWidget);
    expect(
      find.bySemanticsLabel(RegExp('^Ann, 25, Less than 1 km away in')),
      findsOneWidget,
    );
    semantics.dispose();
  });

  testWidgets('shows an ad after five pandas on Free only', (tester) async {
    backend.pandas = [for (var i = 0; i < 6; i++) pandaBody('p$i', 'Panda$i')];
    await open(tester, backend);
    for (var i = 0; i < 5; i++) {
      await press(tester, 'Pass on Panda$i');
    }
    expect(find.text('See plans in the Shop'), findsOneWidget);
    expect(find.text('Photo by Jay Wennington on Unsplash'), findsOneWidget);
    await tester.tap(control('Dismiss ad').first);
    await tester.pumpAndSettle();
    expect(topName('Panda5, 25'), findsOneWidget);
    expect(
      backend.calls.where((c) => c.startsWith('POST /discover/ad')),
      isEmpty,
    );
  });

  testWidgets('an ad fits at the largest sizes', (tester) async {
    backend.pandas = [for (var i = 0; i < 6; i++) pandaBody('p$i', 'Panda$i')];
    await open(tester, backend, preferences: appearance(large: true));
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
    for (var i = 0; i < 5; i++) {
      await press(tester, 'Pass on Panda$i');
    }
    expect(find.text('See plans in the Shop'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the profile page hands the choice back to the deck', (
    tester,
  ) async {
    await open(tester, backend);
    await tester.tap(find.byType(PandaCard).last);
    await tester.pumpAndSettle();
    expect(control('More options'), findsOneWidget);
    await tester.tap(find.text('Like'));
    await tester.pumpAndSettle();
    expect(backend.calls, contains('POST /discover/a/like'));
    expect(topName('Ben, 25'), findsOneWidget);
  });

  testWidgets('blocks from the profile page', (tester) async {
    await open(tester, backend);
    await tester.tap(find.byType(PandaCard).last);
    await tester.pumpAndSettle();
    await press(tester, 'More options');
    await tester.tap(find.text('Block'));
    await tester.pumpAndSettle();
    expect(find.text('Block Ann?'), findsOneWidget);
    await tester.tap(find.text('Block'));
    await tester.pumpAndSettle();
    expect(backend.calls, contains('POST /blocks'));
    expect(topName('Ben, 25'), findsOneWidget);
  });

  testWidgets('swipes without dragging for screen readers', (tester) async {
    final semantics = tester.ensureSemantics();
    await open(tester, backend);
    final node = tester.getSemantics(
      find.bySemanticsLabel(RegExp('^Ann, 25, 4 km away in Chengdu')),
    );
    final actions = [
      for (final id in node.getSemanticsData().customSemanticsActionIds!)
        CustomSemanticsAction.getAction(id)!.label,
    ];
    expect(
      actions,
      containsAll([
        'Like Ann',
        'Pass on Ann',
        'Super-like Ann',
        "View Ann's profile",
      ]),
    );
    semantics.dispose();
  });

  testWidgets('reduced motion fades without a burst', (tester) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await open(tester, backend);
    await press(tester, 'Like Ann');
    expect(backend.calls, contains('POST /discover/a/like'));
    expect(topName('Ben, 25'), findsOneWidget);
  });

  testWidgets('does not overflow at the largest sizes', (tester) async {
    backend.pandas = [
      pandaBody('a', 'Ann with a very long panda name', tier: 'premium'),
    ];
    await open(tester, backend, preferences: appearance(large: true));
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await press(tester, 'Filters');
    expect(tester.takeException(), isNull);
    // The dialog is too low to pin Apply here, so it is reached by scrolling.
    await tester.ensureVisible(find.text('Apply'));
    await tester.pumpAndSettle();
    expect(find.text('Apply').hitTestable(), findsOneWidget);
    await tester.tap(find.text('Apply'));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(PandaCard).last);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });
}
