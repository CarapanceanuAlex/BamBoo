import 'dart:async';
import 'dart:convert';

import 'package:bamboo/models/message.dart';
import 'package:bamboo/models/panda.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/screens/paywall.dart';
import 'package:bamboo/router.dart';
import 'package:bamboo/state/mood.dart';
import 'package:bamboo/state/pandas.dart';
import 'package:bamboo/state/photos.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/bottom_nav.dart';
import 'package:bamboo/widgets/button.dart';
import 'package:bamboo/widgets/mood_reel.dart';
import 'package:bamboo/widgets/passing_scroll.dart';
import 'package:bamboo/widgets/pressable.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

late FakeBackend backend;
final copied = <String>[];

Finder control(String label) =>
    find.byWidgetPredicate((w) => w is Pressable && w.label == label);
Finder button(String label) => find.widgetWithText(Button, label);
Finder get commentField => find.byWidgetPredicate(
  (w) => w is TextField && w.textInputAction == TextInputAction.send,
);
Finder navTab(String label) =>
    find.descendant(of: find.byType(BottomNav), matching: find.text(label));
// The sheet's own surface, below its header.
double sheetTop(WidgetTester tester) =>
    tester.getTopLeft(find.text('Comments')).dy;

// A 1x1 PNG.
final png = base64Decode(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
);

Future<void> press(WidgetTester tester, String label) async {
  // ensureVisible would also page the feed, so only for what is out of reach.
  if (control(label).hitTestable().evaluate().isEmpty) {
    await tester.ensureVisible(control(label));
    await tester.pumpAndSettle();
  }
  await tester.tap(control(label));
  await tester.pumpAndSettle();
}

Future<void> go(WidgetTester tester, String location) async {
  GoRouter.of(tester.element(find.byType(Navigator).first)).go(location);
  await tester.pumpAndSettle();
}

Future<void> push(WidgetTester tester, String location) async {
  GoRouter.of(tester.element(find.byType(Navigator).first)).push(location);
  await tester.pumpAndSettle();
}

Future<ProviderContainer> start(
  WidgetTester tester, {
  String theme = 'light',
  bool largest = false,
  bool motion = false,
  String? at = Routes.bamboon,
  ChatPhotoPicker? chatPicker,
  DateTime Function()? clock,
}) async {
  if (!motion) stillMotion(tester);
  final c = await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: appearance(theme: theme, large: largest),
    chatPicker: chatPicker,
    clock: clock,
  );
  await logIn(tester);
  if (largest) {
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
  }
  if (at != null) {
    await go(tester, at);
    // The nav's plus ignores taps while it pops in.
    await tester.pump(const Duration(milliseconds: 400));
  }
  return c;
}

// The settings really are the ones asked for.
void expectAppearance(WidgetTester tester, String theme, bool large) {
  final context = tester.element(find.byType(BottomNav, skipOffstage: false));
  expect(
    Theme.of(context).brightness,
    theme == 'dark' ? Brightness.dark : Brightness.light,
  );
  expect(context.metrics.uiScale, large ? 1.25 : 0.875);
}

Future<List<ChatPhoto>> pickPng(ImageSource source, int room) async => [
  ChatPhoto(url: '', width: 1, height: 1, bytes: png),
];

void main() {
  setUp(() {
    backend = FakeBackend();
    copied.clear();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (call) async {
          if (call.method == 'Clipboard.setData') {
            copied.add((call.arguments as Map)['text'] as String);
          }
          return null;
        });
  });

  for (final theme in ['light', 'dark']) {
    for (final large in [false, true]) {
      group('$theme, large: $large', () {
        testWidgets('feed, sheet, new post and earnings fit', (tester) async {
          backend
            ..addPost('p1', caption: 'Lunch :happy: ' * 12)
            ..addPost('p2', coinPrice: 30, requiredTier: 'premium')
            ..addPost('mine', creator: 'me', coinPrice: 15)
            ..earned = 12
            ..wallet['coins'] = 7;
          final first = backend.addComment('p1', 'a long comment ' * 10);
          backend.addComment(
            'p1',
            'reply',
            author: 'a',
            parentId: first['id'] as String,
            replyTo: 'b',
            extra: {
              'gift': {'kind': 'lantern', 'count': 3},
            },
          );
          await start(tester, theme: theme, largest: large);
          expectAppearance(tester, theme, large);
          expect(tester.takeException(), isNull);
          expect(find.text('Ann'), findsOneWidget);
          void expectTargets(List<String> labels) {
            for (final label in labels) {
              final target = control(label).hitTestable();
              expect(target, findsOneWidget, reason: label);
              // Measured on screen, so a shrunk button shows.
              final box = tester.getRect(target);
              expect(box.width, greaterThanOrEqualTo(43.9), reason: label);
              expect(box.height, greaterThanOrEqualTo(43.9), reason: label);
            }
          }

          expectTargets([
            'Creator earnings',
            "Open Ann's profile",
            'Like post',
            'Comments, 2',
            "Share Ann's post",
          ]);

          await press(tester, 'Comments, 2');
          await tester.dragUntilVisible(
            control('View 1 reply').hitTestable(),
            find.byType(ListView).last,
            const Offset(0, -80),
          );
          await tester.pumpAndSettle();
          await press(tester, 'View 1 reply');
          expect(tester.takeException(), isNull);
          expect(control('Post comment'), findsOneWidget);
          await press(tester, 'Add a gift');
          await press(tester, 'Bamboo. You have 30');
          expect(tester.takeException(), isNull);
          tester.view.viewInsets = const FakeViewPadding(bottom: 260);
          addTearDown(tester.view.resetViewInsets);
          await tester.pumpAndSettle();
          await tester.tap(commentField);
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          expect(control('Post comment').hitTestable(), findsOneWidget);
          tester.view.resetViewInsets();
          await tester.pumpAndSettle();
          await press(tester, 'Close comments');

          // My own post has one button more.
          final pages = tester.widget<PageView>(find.byType(PageView));
          pages.controller!.jumpToPage(2);
          await tester.pumpAndSettle();
          expectTargets([
            'Open your account',
            'Like post',
            'Comments, 0',
            'Post options',
            "Share Bao's post",
          ]);
          expect(tester.takeException(), isNull);
          pages.controller!.jumpToPage(0);
          await tester.pumpAndSettle();

          await tester.fling(
            find.byType(PageView),
            const Offset(0, -300),
            2000,
          );
          await tester.pumpAndSettle();
          expect(find.text('Members only'), findsOneWidget);
          expect(tester.takeException(), isNull);
          await press(tester, 'Unlock with 30 coins');
          expect(find.text('Not enough coins.'), findsOneWidget);
          expect(tester.takeException(), isNull);

          await push(tester, Routes.newPost);
          await tester.ensureVisible(find.byType(Switch).first);
          await tester.tap(find.byType(Switch).first);
          await tester.pumpAndSettle();
          await press(tester, 'Emoji');
          expect(tester.takeException(), isNull);

          await go(tester, Routes.bamboon);
          await push(tester, Routes.earningsPage('mine'));
          expect(find.text('12 coins'), findsOneWidget);
          expect(tester.takeException(), isNull);
        });
      });
    }
  }

  testWidgets('a double tap likes, never unlikes, with a heart', (
    tester,
  ) async {
    backend.addPost('p1');
    await start(tester, motion: true, at: null);
    await tester.tap(navTab('Bamboon'));
    // The nav's shine never settles.
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    final heart = find.descendant(
      of: find.byType(MoodReel),
      matching: find.byWidgetPredicate((w) => w is Icon && (w.size ?? 0) > 100),
    );
    Future<void> doubleTap() async {
      final at =
          tester.getCenter(find.byType(PageView)) - const Offset(60, 120);
      await tester.tapAt(at);
      await tester.pump(const Duration(milliseconds: 60));
      await tester.tapAt(at);
      await tester.pump(const Duration(milliseconds: 200));
      expect(heart, findsOneWidget);
      await tester.pump(const Duration(seconds: 1));
      expect(heart, findsNothing);
    }

    await doubleTap();
    expect(control('Unlike post'), findsOneWidget);
    await doubleTap();
    expect(control('Unlike post'), findsOneWidget);
    expect(backend.calls.where((c) => c.endsWith('/like')), hasLength(1));
    await tester.tap(control('Unlike post'));
    await tester.pump(const Duration(seconds: 1));
    expect(control('Like post'), findsOneWidget);
  });

  testWidgets('with motion the heart pops and the nav grows a plus', (
    tester,
  ) async {
    backend.addPost('p1');
    await start(tester, motion: true, at: null);
    await tester.tap(navTab('Bamboon'));
    // The nav's shine never settles.
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    final at = tester.getCenter(find.byType(PageView)) - const Offset(60, 120);
    await tester.tapAt(at);
    await tester.pump(const Duration(milliseconds: 60));
    await tester.tapAt(at);
    await tester.pump(const Duration(milliseconds: 200));
    Finder heart() => find.descendant(
      of: find.byType(MoodReel),
      matching: find.byWidgetPredicate((w) => w is Icon && (w.size ?? 0) > 100),
    );
    expect(heart(), findsOneWidget);
    await tester.pump(const Duration(seconds: 1));
    expect(heart(), findsNothing);
    await tester.tap(control('Bamboon, new post'));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('New post'), findsOneWidget);
  });

  testWidgets('the raised plus takes taps at its top, after it popped in', (
    tester,
  ) async {
    await start(tester, at: null);
    await tester.tap(navTab('Bamboon'));
    await tester.pump();
    // Still popping: a quick second tap does nothing.
    await tester.tap(control('Bamboon, new post'));
    await tester.pumpAndSettle();
    expect(control('Add a photo'), findsNothing);
    await tester.pump(const Duration(milliseconds: 400));
    final bar = tester.getRect(find.byType(BottomNav));
    final cell = tester.getRect(control('Bamboon, new post'));
    await tester.tapAt(Offset(cell.center.dx, bar.top + 6));
    await tester.pumpAndSettle();
    expect(control('Add a photo'), findsOneWidget);
  });

  testWidgets('reduced motion shows no heart', (tester) async {
    backend.addPost('p1');
    await start(tester);
    final at = tester.getCenter(find.byType(PageView)) - const Offset(60, 120);
    await tester.tapAt(at);
    await tester.pump(const Duration(milliseconds: 60));
    await tester.tapAt(at);
    await tester.pump();
    expect(
      find.byWidgetPredicate((w) => w is Icon && (w.size ?? 0) > 100),
      findsNothing,
    );
    await tester.pumpAndSettle();
  });

  testWidgets('reduced motion switched on mid-pop clears the heart', (
    tester,
  ) async {
    backend.addPost('p1');
    await start(tester, motion: true, at: null);
    await tester.tap(navTab('Bamboon'));
    // The nav's shine never settles.
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    final heart = find.descendant(
      of: find.byType(MoodReel),
      matching: find.byWidgetPredicate((w) => w is Icon && (w.size ?? 0) > 100),
    );
    final at = tester.getCenter(find.byType(PageView)) - const Offset(60, 120);
    await tester.tapAt(at);
    await tester.pump(const Duration(milliseconds: 60));
    await tester.tapAt(at);
    await tester.pump(const Duration(milliseconds: 200));
    expect(heart, findsOneWidget);
    stillMotion(tester);
    await tester.pump();
    await tester.pump();
    expect(heart, findsNothing);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('the feed shows loading, an error, then empty', (tester) async {
    final answer = Completer<http.Response>();
    backend.on['GET /mood/posts'] = (_) => answer.future;
    await start(tester, at: null);
    await tester.tap(navTab('Bamboon'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    answer.complete(jsonResponse({'error': 'Nope.'}, 500));
    await tester.pumpAndSettle();
    expect(find.text('The feed could not be loaded.'), findsOneWidget);
    backend.on.clear();
    await tester.tap(button('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Nothing here yet'), findsOneWidget);
  });

  testWidgets('a failed re-read keeps the posts and says so', (tester) async {
    backend.addPost('p1', coinPrice: 5);
    await start(tester);
    backend.on['GET /mood/posts'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await press(tester, 'Unlock with 5 coins');
    expect(find.text('Members only'), findsOneWidget);
    backend.on.clear();
    await press(tester, 'The feed could not be refreshed. Try again');
    expect(find.text('Members only'), findsNothing);
    expect(backend.wallet['coins'], 2);
  });

  testWidgets('locked posts lead to the Shop and the paywall', (tester) async {
    backend.addPost('p1', coinPrice: 30, requiredTier: 'plus');
    await start(tester);
    expect(control('Comments, 0'), findsOneWidget);
    expect(tester.widget<Pressable>(control('Comments, 0')).onTap, isNull);
    expect(tester.widget<Pressable>(control('Like post')).onTap, isNull);
    await press(tester, 'Get Bamboo+ to unlock');
    expect(find.byType(MoodReel), findsNothing);
    expect(
      tester.widget<PaywallScreen>(find.byType(PaywallScreen)).plan,
      TierId.plus,
    );
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await press(tester, 'Unlock with 30 coins');
    await press(tester, 'Get coins in the Shop');
    expect(find.byType(MoodReel), findsNothing);
    expect(find.text('Shop'), findsWidgets);
  });

  testWidgets('Share copies the text and says so for a moment', (tester) async {
    backend.addPost('p1');
    await start(tester);
    final said = <String>[];
    tester.binding.defaultBinaryMessenger.setMockDecodedMessageHandler(
      SystemChannels.accessibility,
      (message) async {
        if (message case {'data': {'message': final String text}}) {
          said.add(text);
        }
        return null;
      },
    );
    await tester.tap(control("Share Ann's post"));
    await tester.pump();
    expect(copied, ['Check out Ann on BamBOOning']);
    expect(said, ['Copied']);
    expect(control('Copied'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    expect(control("Share Ann's post"), findsOneWidget);
  });

  testWidgets('a video opens outside the app', (tester) async {
    backend
      ..addPost('p1', video: {'provider': 'youtube', 'videoId': 'abc'})
      ..addPost(
        'p2',
        video: {'provider': 'facebook', 'href': 'http://insecure.example/v'},
      );
    await start(tester);
    expect(find.text('Video: YouTube'), findsOneWidget);
    await press(tester, 'Play video: Bamboo lunch :happy:');
    expect('${openedLinks.single}', 'https://www.youtube.com/watch?v=abc');
    await tester.fling(find.byType(PageView), const Offset(0, -400), 2000);
    await tester.pumpAndSettle();
    expect(find.text('Video: Facebook'), findsOneWidget);
    await tester.tap(button('Watch with sound'));
    await tester.pumpAndSettle();
    expect(openedLinks, hasLength(1));
    expect(find.text('Could not open the video.'), findsOneWidget);
  });

  testWidgets('a new post from the nav keeps its draft when refused', (
    tester,
  ) async {
    backend.addPost('p1');
    await start(tester, chatPicker: pickPng);
    await press(tester, 'Bamboon, new post');
    expect(find.text('New post'), findsOneWidget);
    expect(tester.widget<Button>(button('Post')).disabled, isTrue);
    await press(tester, 'Add a photo');
    await tester.tap(find.text('Photo library'));
    await tester.pumpAndSettle();
    expect(control('Change the photo'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Tea ');
    await press(tester, 'Emoji');
    await press(tester, 'Insert happy emoji');
    expect(find.text('10/300'), findsNothing);
    expect(find.text('11/300'), findsOneWidget);
    backend.on['POST /mood/posts'] = (_) async =>
        jsonResponse({'error': 'Could not publish your post.'}, 400);
    await tester.ensureVisible(button('Post'));
    await tester.tap(button('Post'));
    await tester.pumpAndSettle();
    expect(find.text('Could not publish your post.'), findsOneWidget);
    expect(find.text('Tea 😄'), findsOneWidget);
    expect(control('Change the photo'), findsOneWidget);
    backend.on.clear();
    await tester.ensureVisible(button('Post'));
    await tester.tap(button('Post'));
    await tester.pumpAndSettle();
    expect(find.text('New post'), findsNothing);
    expect(backend.posts.first['caption'], 'Tea :happy:');
    // The new post is the page in view.
    expect(control('Post options').hitTestable(), findsOneWidget);
  });

  testWidgets('a paywall needs a price or a plan', (tester) async {
    await start(tester, at: null, chatPicker: pickPng);
    await push(tester, Routes.newPost);
    await press(tester, 'Add a photo');
    await tester.tap(find.text('Take photo'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byType(Switch).first);
    await tester.tap(find.byType(Switch).first);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byType(Switch).last);
    await tester.tap(find.byType(Switch).last);
    await tester.pumpAndSettle();
    expect(find.text('Pick a price or a plan.'), findsOneWidget);
    expect(tester.widget<Button>(button('Post')).disabled, isTrue);
    await press(tester, 'Bamboo+');
    expect(find.text('Pick a price or a plan.'), findsNothing);
    await tester.ensureVisible(button('Post'));
    await tester.tap(button('Post'));
    await tester.pumpAndSettle();
    expect(backend.posts.single['requiredTier'], 'plus');
    expect(backend.posts.single['coinPrice'], isNull);
  });

  testWidgets('the own menu leads to earnings and deletes', (tester) async {
    backend.addPost('mine', creator: 'me', coinPrice: 15);
    await start(tester);
    expect(find.text('Paywalled · 15 coins'), findsOneWidget);
    await press(tester, 'Post options');
    await tester.tap(button('Earnings'));
    await tester.pumpAndSettle();
    expect(
      find.byWidgetPredicate(
        (w) => w is Semantics && (w.properties.selected ?? false),
      ),
      findsWidgets,
    );
    expect(find.text('15 coins · 0 unlocks'), findsOneWidget);
    await press(tester, 'Back');

    backend.on['DELETE /mood/posts/mine'] = (_) async =>
        jsonResponse({'error': 'Could not delete your post.'}, 500);
    await press(tester, 'Post options');
    await tester.tap(button('Delete post'));
    await tester.pumpAndSettle();
    await tester.tap(button('Delete'));
    await tester.pumpAndSettle();
    expect(find.text('Could not delete your post.'), findsOneWidget);
    backend.on.clear();
    await tester.tap(button('Delete'));
    await tester.pumpAndSettle();
    expect(find.text('Delete this post?'), findsNothing);
    expect(find.text('Nothing here yet'), findsOneWidget);
  });

  testWidgets('earnings from Account: error, retry, empty', (tester) async {
    backend.on['GET /me/earnings'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await start(tester, at: Routes.account);
    await press(tester, 'Creator earnings');
    expect(find.text('Something went wrong'), findsOneWidget);
    backend.on.clear();
    await tester.tap(button('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('No paywalled posts yet'), findsOneWidget);
    await tester.ensureVisible(button('New post'));
    await tester.tap(button('New post'));
    await tester.pumpAndSettle();
    expect(control('Add a photo'), findsOneWidget);
  });

  testWidgets('the bar opens earnings and an old link lands on Bamboon', (
    tester,
  ) async {
    await start(tester, at: Routes.mood);
    expect(find.text('Nothing here yet'), findsOneWidget);
    await press(tester, 'Creator earnings');
    expect(find.text('Plan-only posts earn no coins.'), findsOneWidget);
  });

  int reads() => backend.calls.where((c) => c == 'GET /mood/posts').length;

  Future<void> nextPage(WidgetTester tester) async {
    await tester.fling(find.byType(PageView), const Offset(0, -400), 2000);
    await tester.pumpAndSettle();
  }

  // The caption of the page in view.
  Finder inView(String text) => find.text(text).hitTestable();

  testWidgets('a re-read stays on the post in view', (tester) async {
    for (final id in ['p1', 'p2', 'p3', 'p4']) {
      backend.addPost(id, caption: 'post $id');
    }
    final c = await start(tester);
    await nextPage(tester);
    expect(inView('post p2'), findsOneWidget);
    Future<void> reread() async {
      await c.read(moodProvider.notifier).reload();
      await tester.pumpAndSettle();
    }

    // Someone else posted: everything moved down one.
    final fresh = backend.addPost('p0', caption: 'post p0');
    backend.posts
      ..remove(fresh)
      ..insert(0, fresh);
    await reread();
    expect(inView('post p2'), findsOneWidget);
    backend.posts.removeWhere((p) => p['id'] == 'p0' || p['id'] == 'p1');
    await reread();
    expect(inView('post p2'), findsOneWidget);
    // The post itself is gone: the one that took its place.
    backend.posts.removeWhere((p) => p['id'] == 'p2');
    await reread();
    expect(inView('post p3'), findsOneWidget);
    // A post of mine just published is the first page.
    await c.read(moodProvider.notifier).createPost(png, caption: 'mine now');
    await tester.pumpAndSettle();
    expect(find.text('post p3').hitTestable(), findsNothing);
    expect(control('Post options').hitTestable(), findsOneWidget);
  });

  testWidgets('old links are renewed when the tab or app is shown again', (
    tester,
  ) async {
    backend.addPost('p1', video: {'provider': 'youtube', 'videoId': 'abc'});
    var now = DateTime(2026, 12, 24, 12);
    await start(tester, clock: () => now);
    Future<void> awayAndBack() async {
      await tester.tap(navTab('Shop'));
      await tester.pumpAndSettle();
      await tester.tap(navTab('Bamboon'));
      await tester.pumpAndSettle();
    }

    now = now.add(const Duration(minutes: 40));
    await awayAndBack();
    expect(reads(), 1);
    now = now.add(const Duration(minutes: 10));
    await awayAndBack();
    expect(reads(), 2);
    now = now.add(const Duration(minutes: 50));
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
    expect(reads(), 3);
  });

  testWidgets('a photo that fails is read again once, then can be retried', (
    tester,
  ) async {
    // Every photo fails in a test.
    backend.addPost('p1');
    await start(tester);
    await tester.pumpAndSettle();
    expect(reads(), 2);
    expect(find.text('This photo could not be loaded.'), findsOneWidget);
    await tester.tap(button('Try again'));
    // The tap waits out the double tap around the photo.
    await tester.pump(const Duration(milliseconds: 400));
    await tester.pumpAndSettle();
    expect(reads(), 3);
    expect(find.text('This photo could not be loaded.'), findsOneWidget);
  });

  testWidgets('an unclear publish says to check Bamboon first', (tester) async {
    final c = await start(tester, at: null, chatPicker: pickPng);
    await push(tester, Routes.newPost);
    await press(tester, 'Add a photo');
    await tester.tap(find.text('Photo library'));
    await tester.pumpAndSettle();
    backend.on['POST /mood/posts'] = (_) async =>
        throw http.ClientException('dropped');
    await tester.ensureVisible(button('Post'));
    await tester.tap(button('Post'));
    await tester.pumpAndSettle();
    expect(
      find.text(
        'Your post may have been published. Check Bamboon before posting again.',
      ),
      findsOneWidget,
    );
    expect(c.read(moodProvider).created, 0);
  });

  testWidgets('a blocked panda is not named as the one replied to', (
    tester,
  ) async {
    backend
      ..addPost('p1')
      ..blocked.add('c');
    final first = backend.addComment('p1', 'Nice');
    backend.addComment(
      'p1',
      'agreed',
      parentId: first['id'] as String,
      replyTo: 'c',
    );
    final c = await start(tester);
    // Known from before the block.
    c.read(pandasProvider.notifier).remember([
      Panda.fromJson(pandaBody('c', 'Cleo')),
    ]);
    await press(tester, 'Comments, 2');
    await press(tester, 'View 1 reply');
    expect(find.text('agreed'), findsOneWidget);
    expect(find.text('Cleo'), findsNothing);
    expect(control("Open Cleo's profile"), findsNothing);
  });

  group('comments', () {
    setUp(() => backend.addPost('p1'));

    Future<void> open(WidgetTester tester, {int count = 0}) async {
      await start(tester);
      await press(tester, 'Comments, $count');
    }

    testWidgets('open at 62%, grow by a drag, and close by a drag', (
      tester,
    ) async {
      await open(tester);
      // 800 high: 62% is 496, 92% is 736; the header sits just under the top.
      final base = sheetTop(tester);
      expect(base, closeTo(800 - 496 + 17, 8));
      await tester.drag(find.text('Comments'), const Offset(0, -200));
      await tester.pumpAndSettle();
      expect(sheetTop(tester), closeTo(base - 240, 1));
      // From expanded, a long drag stops at the base height.
      await tester.drag(find.text('Comments'), const Offset(0, 500));
      await tester.pumpAndSettle();
      expect(sheetTop(tester), closeTo(base, 1));
      await tester.drag(find.text('Comments'), const Offset(0, 200));
      await tester.pumpAndSettle();
      expect(find.text('Comments'), findsNothing);
    });

    testWidgets('grow as the list is scrolled', (tester) async {
      for (var i = 0; i < 20; i++) {
        backend.addComment('p1', 'comment $i');
      }
      await open(tester, count: 20);
      final base = sheetTop(tester);
      await tester.drag(find.text('comment 18'), const Offset(0, -150));
      await tester.pumpAndSettle();
      expect(sheetTop(tester), lessThan(base - 100));
    });

    testWidgets('close by the X, the dimmed area and Back', (tester) async {
      await open(tester);
      expect(find.text('No comments yet'), findsOneWidget);
      await press(tester, 'Close comments');
      expect(find.text('Comments'), findsNothing);
      await press(tester, 'Comments, 0');
      await tester.tapAt(const Offset(100, 80));
      await tester.pumpAndSettle();
      expect(find.text('Comments'), findsNothing);
      await press(tester, 'Comments, 0');
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Comments'), findsNothing);
      expect(find.byType(MoodReel), findsOneWidget);
    });

    testWidgets('reply, like and open a profile', (tester) async {
      final first = backend.addComment('p1', 'Nice');
      await open(tester, count: 1);
      await press(tester, 'Like comment');
      expect(control('Unlike comment'), findsOneWidget);
      await press(tester, 'Reply to Ben');
      expect(find.text('Replying to Ben'), findsOneWidget);
      await tester.enterText(commentField, 'Thanks');
      await tester.pump();
      await press(tester, 'Post comment');
      // My reply opened its thread.
      expect(control('Hide replies'), findsOneWidget);
      expect(backend.comments['p1']!.first['parentId'], first['id']);
      expect(find.text('replying to'), findsOneWidget);
      await press(tester, "Open Ben's profile");
      expect(find.text('Comments'), findsNothing);
      expect(find.text('Ben'), findsWidgets);
    });

    testWidgets('a failed send puts the draft back, also after closing', (
      tester,
    ) async {
      backend.addComment('p1', 'Nice');
      await open(tester, count: 1);
      final answer = Completer<http.Response>();
      backend.on['POST /mood/posts/p1/comments'] = (_) => answer.future;
      await press(tester, 'Reply to Ben');
      await press(tester, 'Add a gift');
      await press(tester, 'Bamboo. You have 30');
      await tester.ensureVisible(button('Add 1 bamboo'));
      await tester.pumpAndSettle();
      await tester.tap(button('Add 1 bamboo'));
      await tester.pumpAndSettle();
      await tester.enterText(commentField, 'For you');
      await tester.pump();
      await press(tester, 'Post comment');
      expect(tester.widget<TextField>(commentField).controller!.text, isEmpty);
      await press(tester, 'Close comments');
      answer.complete(jsonResponse({'error': 'Could not post it.'}, 500));
      await tester.pumpAndSettle();
      await press(tester, 'Comments, 1');
      expect(find.text('Could not post it.'), findsOneWidget);
      expect(find.text('For you'), findsOneWidget);
      expect(find.text('Replying to Ben'), findsOneWidget);
      expect(control('Remove the gift: 1 bamboo'), findsOneWidget);
      backend.on.clear();
      await press(tester, 'Post comment');
      expect(find.text('Could not post it.'), findsNothing);
      expect(backend.wallet['bamboo'], 29);
    });

    testWidgets('unsent comments wait for an empty box, one at a time', (
      tester,
    ) async {
      await open(tester);
      const send = 'POST /mood/posts/p1/comments';
      final answers = <Completer<http.Response>>[];
      backend.on[send] = (_) {
        answers.add(Completer());
        return answers.last.future;
      };
      Future<void> type(String text) async {
        await tester.enterText(commentField, text);
        await tester.pump();
      }

      String typed() => tester.widget<TextField>(commentField).controller!.text;
      await press(tester, 'Add a gift');
      await press(tester, 'Bamboo. You have 30');
      await tester.ensureVisible(button('Add 1 bamboo'));
      await tester.pumpAndSettle();
      await tester.tap(button('Add 1 bamboo'));
      await tester.pumpAndSettle();
      await type('first');
      await press(tester, 'Post comment');
      await type('second');
      await press(tester, 'Post comment');
      await type('something else');
      for (final answer in answers) {
        answer.complete(jsonResponse({'error': 'Could not post it.'}, 500));
      }
      await tester.pumpAndSettle();
      // What is being written stays as it is, and nothing is added to it.
      expect(typed(), 'something else');
      expect(control('Remove the gift: 1 bamboo'), findsNothing);
      expect(find.textContaining('waiting'), findsOneWidget);
      backend.on.clear();
      await press(tester, 'Post comment');
      expect(typed(), 'first');
      expect(control('Remove the gift: 1 bamboo'), findsOneWidget);
      await press(tester, 'Post comment');
      expect(typed(), 'second');
      expect(control('Remove the gift: 1 bamboo'), findsNothing);
      await press(tester, 'Post comment');
      expect(typed(), isEmpty);
      expect(find.textContaining('waiting'), findsNothing);
    });

    testWidgets('a restored draft stays until it is sent or cleared', (
      tester,
    ) async {
      await open(tester);
      const send = 'POST /mood/posts/p1/comments';
      String typed() => tester.widget<TextField>(commentField).controller!.text;
      Future<void> reopen() async {
        await press(tester, 'Close comments');
        await press(tester, 'Comments, 0');
      }

      Future<void> fail(String text) async {
        backend.on[send] = (_) async => jsonResponse({'error': 'No.'}, 500);
        await tester.enterText(commentField, text);
        await tester.pump();
        await press(tester, 'Post comment');
        backend.on.clear();
      }

      await fail('keep me');
      expect(typed(), 'keep me');
      await reopen();
      expect(typed(), 'keep me');
      expect(find.text('No.'), findsOneWidget);
      await tester.enterText(commentField, 'keep me too');
      await reopen();
      expect(typed(), 'keep me too');
      await tester.enterText(commentField, '');
      await tester.pump();
      await reopen();
      expect(typed(), isEmpty);
      await fail('send me');
      await press(tester, 'Post comment');
      await press(tester, 'Close comments');
      await press(tester, 'Comments, 1');
      expect(typed(), isEmpty);
    });

    testWidgets('Back closes a tray before the sheet', (tester) async {
      backend.gifs = [];
      await open(tester);
      for (final (tray, shown) in [
        ('Emoji', 'Keyboard'),
        ('Add a gift', 'Close gifts'),
        ('GIF', 'Close GIF'),
      ]) {
        await press(tester, tray);
        expect(control(shown), findsOneWidget, reason: tray);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(control(shown), findsNothing, reason: tray);
        expect(find.text('Comments'), findsOneWidget, reason: tray);
      }
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Comments'), findsNothing);
    });

    testWidgets('send a picked GIF', (tester) async {
      backend.gifs = [
        {
          'id': '1',
          'previewUrl': 'https://static.klipy.com/p.gif',
          'url': 'https://static.klipy.com/a.gif',
          'width': 200,
          'height': 100,
          'title': 'wave',
        },
      ];
      await open(tester);
      await press(tester, 'GIF');
      await press(tester, 'Pick GIF: wave');
      expect(control('Remove the GIF'), findsOneWidget);
      await press(tester, 'Post comment');
      final sent = backend.sent('POST /mood/posts/p1/comments');
      expect((jsonDecode(sent.body) as Map)['gif'], isNotNull);
      expect(control('Remove the GIF'), findsNothing);
    });

    testWidgets('the Shop button of the gift tray closes the sheet', (
      tester,
    ) async {
      await open(tester);
      await press(tester, 'Add a gift');
      await tester.ensureVisible(button('Get more in the Shop'));
      await tester.pumpAndSettle();
      await tester.tap(button('Get more in the Shop'));
      await tester.pumpAndSettle();
      expect(find.text('Comments'), findsNothing);
      expect(find.byType(MoodReel), findsNothing);
    });

    testWidgets('a failed load says why and retries', (tester) async {
      const list = 'GET /mood/posts/p1/comments';
      backend.on[list] = (_) async => jsonResponse({'error': 'Nope.'}, 500);
      await open(tester);
      expect(find.text('Nope.'), findsOneWidget);
      backend.on.clear();
      await tester.ensureVisible(button('Try again').last);
      await tester.tap(button('Try again').last);
      await tester.pumpAndSettle();
      expect(find.text('No comments yet'), findsOneWidget);
    });
  });

  testWidgets('a swipe on a tall unlock card still changes page', (
    tester,
  ) async {
    backend
      ..addPost('p1', coinPrice: 30, requiredTier: 'premium')
      ..addPost('p2', caption: 'second post');
    await start(tester, largest: true);
    // Once to the card's end, then on to the feed.
    final card = find.byType(PassingScroll);
    for (var i = 0; i < 3; i++) {
      if (card.hitTestable().evaluate().isEmpty) break;
      await tester.fling(card, const Offset(0, -150), 1000);
      await tester.pumpAndSettle();
    }
    expect(find.text('second post', findRichText: true), findsOneWidget);
    expect(card.hitTestable(), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a post that goes mid-drag leaves the feed usable', (
    tester,
  ) async {
    backend
      ..addPost('p1', coinPrice: 30)
      ..addPost('p2', caption: 'second post')
      ..addPost('p3', caption: 'third post');
    final c = await start(tester);
    final finger = await tester.startGesture(
      tester.getCenter(find.byType(PassingScroll)),
    );
    await finger.moveBy(const Offset(0, -30));
    await finger.moveBy(const Offset(0, -30));
    backend.posts.removeAt(0);
    await c.read(moodProvider.notifier).reload();
    await tester.pumpAndSettle();
    await finger.up();
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    expect(find.text('second post', findRichText: true), findsOneWidget);
    await tester.fling(find.byType(MoodReel), const Offset(0, -300), 1000);
    await tester.pumpAndSettle();
    expect(find.text('third post', findRichText: true), findsOneWidget);
  });
}
