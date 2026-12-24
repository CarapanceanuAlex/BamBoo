import 'dart:async';
import 'dart:typed_data';

import 'package:bamboo/models/message.dart';
import 'package:bamboo/router.dart';
import 'package:bamboo/state/photos.dart';
import 'package:bamboo/widgets/button.dart';
import 'package:bamboo/widgets/message_bubble.dart';
import 'package:bamboo/widgets/panda_card.dart';
import 'package:bamboo/widgets/pressable.dart';
import 'package:bamboo/widgets/slider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';

import 'support.dart';

late FakeBackend backend;

Finder control(String label) =>
    find.byWidgetPredicate((w) => w is Pressable && w.label == label);
Finder button(String label) => find.widgetWithText(Button, label);
Finder get messageField => find.byWidgetPredicate(
  (w) => w is TextField && w.textInputAction == TextInputAction.send,
);

Future<void> press(WidgetTester tester, String label) async {
  await tester.ensureVisible(control(label));
  await tester.pumpAndSettle();
  await tester.tap(control(label));
  await tester.pumpAndSettle();
}

Future<ProviderContainer> start(
  WidgetTester tester, {
  String theme = 'light',
  bool largest = false,
  String? at,
}) async {
  final c = await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: appearance(theme: theme, large: largest),
  );
  await logIn(tester);
  if (largest) {
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
  }
  if (at != null) await go(tester, at);
  return c;
}

Future<void> go(WidgetTester tester, String location) async {
  GoRouter.of(tester.element(find.byType(Navigator).first)).go(location);
  await tester.pumpAndSettle();
}

void openKeyboard(WidgetTester tester) {
  tester.view.viewInsets = const FakeViewPadding(bottom: 260);
  addTearDown(tester.view.resetViewInsets);
}

void main() {
  setUp(() {
    backend = FakeBackend();
    backend.addMatch('a');
  });

  for (final theme in ['light', 'dark']) {
    group(theme, () {
      testWidgets('Matches lists chats with their unread count', (
        tester,
      ) async {
        backend
          ..addMessage('m-a', 'hello there')
          ..addMatch('b')
          ..status = 'Munching'
          ..likers = [pandaBody('z', 'Zed')];
        await start(tester, theme: theme, at: Routes.matches);
        expect(find.text('hello there'), findsOneWidget);
        expect(find.text('Ann'), findsWidgets);
        expect(find.text('Ben'), findsWidgets);
        expect(find.text('1'), findsWidgets);
        expect(tester.takeException(), isNull);
      });

      testWidgets('opens a chat, sends and reads it', (tester) async {
        backend.addMessage('m-a', 'hello there');
        await start(tester, theme: theme, at: Routes.chat('m-a'));
        expect(find.text('hello there'), findsOneWidget);
        expect(backend.calls, contains('POST /matches/m-a/read'));
        await tester.enterText(messageField, 'hi 😄');
        await tester.pump();
        await press(tester, 'Send');
        expect(backend.messages['m-a']!.last['text'], 'hi :happy:');
        expect(find.text('Sent'), findsOneWidget);
        expect(
          tester.widget<TextField>(messageField).controller!.text,
          isEmpty,
        );
        expect(tester.takeException(), isNull);
      });

      testWidgets('reports in three steps', (tester) async {
        await start(tester, theme: theme, at: Routes.chat('m-a'));
        await press(tester, 'Chat options');
        await tester.tap(find.text('Report'));
        await tester.pumpAndSettle();
        expect(find.text('What would you like to report?'), findsOneWidget);
        await press(tester, 'Something they said in chat');
        await tester.tap(button('Next'));
        await tester.pumpAndSettle();
        await press(tester, 'Harassment');
        await tester.enterText(find.byType(TextField).last, 'rude');
        await tester.tap(button('Next'));
        await tester.pumpAndSettle();
        expect(find.text('Ready to submit?'), findsOneWidget);
        expect(find.text('rude'), findsOneWidget);
        await tester.tap(button('Report and block'));
        await tester.pumpAndSettle();
        expect(find.text("Thanks, we'll look into it."), findsOneWidget);
        await tester.tap(button('Done'));
        await tester.pumpAndSettle();
        expect(find.text('No matches yet'), findsOneWidget);
        expect(backend.blocked, {'a'});
        expect(tester.takeException(), isNull);
      });

      testWidgets('fits a small phone at the largest sizes', (tester) async {
        backend
          ..addMessage('m-a', 'a rather long message that has to wrap a lot')
          ..addMessage('m-a', 'mine :happy:', sender: userId)
          ..addMessage(
            'm-a',
            '',
            extra: {
              'gift': {'kind': 'lantern', 'count': 12},
            },
          )
          ..likers = [pandaBody('z', 'Zed')]
          ..gifs = [];
        await start(tester, theme: theme, largest: true, at: Routes.matches);
        expect(tester.takeException(), isNull);
        await go(tester, Routes.chat('m-a'));
        expect(tester.takeException(), isNull);

        openKeyboard(tester);
        await tester.tap(messageField);
        await tester.enterText(messageField, 'one two three four five ' * 8);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(control('Send').hitTestable(), findsOneWidget);
        tester.view.resetViewInsets();
        await tester.pumpAndSettle();

        await press(tester, 'Emoji');
        expect(tester.takeException(), isNull);
        await press(tester, 'Send a gift');
        await press(tester, 'Bamboo. You have 30');
        expect(tester.takeException(), isNull);
        await press(tester, 'More options');
        await tester.tap(find.text('GIF'));
        await tester.pumpAndSettle();
        openKeyboard(tester);
        await tester.tap(find.byType(TextField).first);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        tester.view.resetViewInsets();

        await go(tester, Routes.reportPage('a', fromChat: true));
        await press(tester, 'Something on their profile');
        await tester.tap(button('Next'));
        await tester.pumpAndSettle();
        openKeyboard(tester);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
      });
    });
  }

  testWidgets('Matches shows an error, retries, then empty', (tester) async {
    backend.matches.clear();
    backend.on['GET /matches'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await start(tester, at: Routes.matches);
    expect(find.text('Try again'), findsOneWidget);
    backend.on.clear();
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('No matches yet'), findsOneWidget);
  });

  testWidgets('a refused unmatch shows why on Matches', (tester) async {
    backend.on['DELETE /matches/m-a'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'Chat options');
    await tester.tap(find.text('Unmatch'));
    await tester.pumpAndSettle();
    await tester.tap(button('Unmatch'));
    await tester.pumpAndSettle();
    expect(
      find.text('Could not unmatch. Nothing was changed.'),
      findsOneWidget,
    );
  });

  testWidgets('likes back from the likes page', (tester) async {
    backend
      ..tier = 'plus'
      ..likers = [pandaBody('z', 'Zed')]
      ..mutual.add('z');
    await start(tester, largest: true, at: Routes.likes);
    expect(tester.takeException(), isNull);
    await press(tester, 'Like Zed back');
    expect(backend.matches.map((m) => m['pandaId']), ['a', 'z']);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a report from a Discover profile returns to Discover', (
    tester,
  ) async {
    await start(tester);
    backend.matches.clear();
    await tester.tap(find.byType(PandaCard).last);
    await tester.pumpAndSettle();
    await press(tester, 'More options');
    await tester.tap(find.text('Report'));
    await tester.pumpAndSettle();
    await press(tester, "They're not a giant panda");
    await tester.tap(button('Next'));
    await tester.pumpAndSettle();
    await press(tester, 'Impostor (not a giant panda)');
    await tester.tap(button('Next'));
    await tester.pumpAndSettle();
    await tester.tap(button('Report and block'));
    await tester.pumpAndSettle();
    await tester.tap(button('Done'));
    await tester.pumpAndSettle();
    expect(find.byType(PandaCard), findsWidgets);
    expect(find.text('Done'), findsNothing);
  });

  testWidgets('the notes row shows yours and your matches\'', (tester) async {
    backend
      ..status = 'Napping'
      ..pandas.first['status'] = {
        'text': 'Munching :happy:',
        'updatedAt': '2026-12-24T08:00:00Z',
      };
    await start(tester, at: Routes.matches);
    expect(control('Your note: Napping. Edit'), findsOneWidget);
    await press(tester, "Ann's note: Munching happy emoji. Open chat");
    expect(find.text('Say hi to start the conversation.'), findsOneWidget);
  });

  testWidgets('a Free user sees a locked liked-you row and likes page', (
    tester,
  ) async {
    backend.likers = [pandaBody('z', 'Zed'), pandaBody('y', 'Yan')];
    stillMotion(tester);
    await start(tester, at: Routes.matches);
    expect(find.text('Zed'), findsNothing);
    await press(tester, '2 pandas liked you. Upgrade to see who');
    expect(find.text('Go further'), findsOneWidget);
    await go(tester, Routes.likes);
    expect(find.text('Upgrade to see who'), findsOneWidget);
    expect(find.text('See plans'), findsOneWidget);
    expect(find.text('Zed'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('empty and error states fit at the largest sizes', (
    tester,
  ) async {
    backend.matches.clear();
    backend.on['GET /matches'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await start(tester, largest: true, at: Routes.matches);
    for (final location in [
      Routes.chat('nope'),
      Routes.likes,
      Routes.reportPage('nope', fromChat: true),
    ]) {
      await go(tester, location);
      expect(tester.takeException(), isNull, reason: location);
    }
    await go(tester, Routes.matches);
    // Scrolled clear of the bottom nav.
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -600));
    await tester.pumpAndSettle();
    backend.on.clear();
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('No matches yet'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('the paperclip menu closes on a tap outside', (tester) async {
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'More options');
    expect(
      tester.getBottomLeft(find.text('GIF')).dy,
      lessThan(tester.getTopLeft(control('More options')).dy),
    );
    await tester.tapAt(const Offset(300, 100));
    await tester.pumpAndSettle();
    expect(find.text('Photo library'), findsNothing);
  });

  testWidgets('the gift slider picks by tap and drag', (tester) async {
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'Send a gift');
    await press(tester, 'Bamboo. You have 30');
    final slider = find.byType(BambooSlider);
    await tester.tapAt(tester.getRect(slider).centerRight - const Offset(2, 0));
    await tester.pumpAndSettle();
    expect(button('Send 30 bamboo'), findsOneWidget);
    await tester.drag(slider, const Offset(-400, 0));
    await tester.pumpAndSettle();
    expect(button('Send 1 bamboo'), findsOneWidget);
  });

  testWidgets('a chat that does not exist says so', (tester) async {
    await start(tester, at: Routes.chat('nope'));
    expect(find.text('Chat not found'), findsOneWidget);
  });

  testWidgets('polls the open chat only while it is shown', (tester) async {
    await start(tester, at: Routes.chat('m-a'));
    backend.addMessage('m-a', 'ping');
    await tester.pump(const Duration(seconds: 3));
    await tester.pumpAndSettle();
    expect(find.text('ping'), findsOneWidget);

    int polls() =>
        backend.calls.where((c) => c == 'GET /matches/m-a/messages').length;
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.hidden);
    final hidden = polls();
    await tester.pump(const Duration(seconds: 10));
    expect(polls(), hidden);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();

    await go(tester, Routes.discover);
    final left = polls();
    await tester.pump(const Duration(seconds: 10));
    expect(polls(), left);
  });

  testWidgets('a failed message says why and can be tapped', (tester) async {
    backend.on['POST /matches/m-a/messages'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await start(tester, at: Routes.chat('m-a'));
    await tester.enterText(messageField, 'hi');
    await tester.pump();
    await press(tester, 'Send');
    expect(find.text('Failed — tap to retry'), findsOneWidget);
    expect(find.text('Nope.'), findsOneWidget);
    backend.on.clear();
    await press(tester, 'Message failed to send. Nope. Tap to retry');
    expect(find.text('Sent'), findsOneWidget);
  });

  testWidgets('builds only the messages on screen', (tester) async {
    for (var i = 0; i < 500; i++) {
      backend.addMessage('m-a', 'line $i');
    }
    await start(tester, at: Routes.chat('m-a'));
    expect(find.text('line 499'), findsOneWidget);
    expect(find.byType(MessageBubble).evaluate().length, lessThan(40));
  });

  testWidgets('emojis are typed as stand-ins at the end', (tester) async {
    await start(tester, at: Routes.chat('m-a'));
    await tester.enterText(messageField, 'yo');
    await press(tester, 'Emoji');
    await press(tester, 'Insert happy emoji');
    final value = tester.widget<TextField>(messageField).controller!.value;
    expect(value.text, 'yo😄');
    expect(value.selection.baseOffset, value.text.length);
  });

  testWidgets('a too long message stays in the box', (tester) async {
    await start(tester, at: Routes.chat('m-a'));
    await tester.enterText(messageField, 'a' * 1001);
    await tester.pump();
    await press(tester, 'Send');
    expect(find.text('Keep messages under 1000 characters.'), findsOneWidget);
    expect(backend.messages['m-a'], isEmpty);
  });

  testWidgets('sends a gift from the tray', (tester) async {
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'Send a gift');
    expect(
      tester.widget<Pressable>(control('Flute. You have 0')).onTap,
      isNull,
    );
    await press(tester, 'Bamboo. You have 30');
    await tester.tap(button('Send 1 bamboo'));
    await tester.pumpAndSettle();
    expect(backend.wallet['bamboo'], 29);
    expect(find.text('You sent 1 bamboo'), findsOneWidget);
  });

  testWidgets('holds picked photos, then sends and views one', (tester) async {
    await pumpWithPicker(tester);
    await press(tester, 'More options');
    await tester.tap(find.text('Photo library'));
    await tester.pumpAndSettle();
    expect(control('Remove photo 1'), findsOneWidget);
    await press(tester, 'Send');
    expect(backend.messages['m-a']!.single['photos'], hasLength(1));
    await press(tester, 'Photo 1 of 1. Tap to view');
    expect(control('Close photo'), findsOneWidget);
    await press(tester, 'Close photo');
    expect(control('Close photo'), findsNothing);
    await press(tester, 'Photo 1 of 1. Tap to view');
    await tester.drag(find.byType(PageView), const Offset(0, 200));
    await tester.pumpAndSettle();
    expect(control('Close photo'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('a picked GIF waits for Send', (tester) async {
    backend.gifs = [
      {
        'id': '1',
        'previewUrl': 'https://static.klipy.com/p.gif',
        'url': 'https://static.klipy.com/a.gif',
        'width': 200,
        'height': 100,
      },
    ];
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'More options');
    await tester.tap(find.text('GIF'));
    await tester.pumpAndSettle();
    expect(find.text('Powered by KLIPY'), findsOneWidget);
    await press(tester, 'Pick GIF: GIF 1 of 1');
    expect(backend.messages['m-a'], isEmpty);
    await press(tester, 'Send');
    expect(backend.messages['m-a']!.single['gif'], isNotNull);
    expect(tester.takeException(), isNull);
  });

  testWidgets('without a Klipy key there is no GIF option', (tester) async {
    backend.gifsConfigured = false;
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'More options');
    expect(find.text('Photo library'), findsOneWidget);
    expect(find.text('GIF'), findsNothing);
  });

  testWidgets('shows typing, then the reply', (tester) async {
    backend.pandas.first['kind'] = 'ai';
    final answer = Completer<http.Response>();
    backend.on['POST /matches/m-a/reply'] = (_) => answer.future;
    await start(tester, at: Routes.chat('m-a'));
    await tester.enterText(messageField, 'hi');
    await tester.pump();
    await tester.tap(control('Send'));
    // The dots never settle.
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.bySemanticsLabel('Ann is typing'), findsOneWidget);
    backend.on.clear();
    answer.complete(backend.handle(backend.sent('POST /matches/m-a/reply')));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('Ann is typing'), findsNothing);
    expect(control('Like message'), findsOneWidget);
    await press(tester, 'Like message');
    expect(control('Unlike message'), findsOneWidget);
  });

  testWidgets('nothing keeps moving under reduced motion', (tester) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    backend.pandas.first['kind'] = 'ai';
    backend.addMessage('m-a', 'hello');
    backend.on['POST /matches/m-a/reply'] = (_) =>
        Completer<http.Response>().future.timeout(const Duration(seconds: 1));
    await start(tester, at: Routes.chat('m-a'));
    await press(tester, 'Like message');
    await tester.enterText(messageField, 'hi');
    await tester.pump();
    // Settles although the panda is typing.
    await press(tester, 'Send');
    expect(find.bySemanticsLabel('Ann is typing'), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text("Couldn't reach Ann."), findsOneWidget);
    await go(tester, Routes.reportPage('a', fromChat: true));
    await press(tester, 'Something they said in chat');
    await tester.tap(button('Next'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 150));
    expect(find.text('What best describes it?'), findsOneWidget);
    expect(tester.hasRunningAnimations, isFalse);
  });

  testWidgets('unmatches after a confirmation', (tester) async {
    await start(tester, at: Routes.matches);
    await tester.tap(find.text('Ann').last);
    await tester.pumpAndSettle();
    await press(tester, 'Chat options');
    await tester.tap(find.text('Unmatch'));
    await tester.pumpAndSettle();
    expect(find.text("Unmatch Ann? This can't be undone."), findsOneWidget);
    await tester.tap(button('Unmatch'));
    await tester.pumpAndSettle();
    expect(find.text('No matches yet'), findsOneWidget);
    expect(find.text('Chat not found'), findsNothing);
    expect(backend.matches, isEmpty);
  });

  testWidgets('blocks from the chat, and only blocks when not interested', (
    tester,
  ) async {
    await start(tester, at: Routes.chat('m-a'));
    await go(tester, Routes.reportPage('a', fromChat: true));
    await press(tester, "I'm just not interested");
    await tester.tap(button('Block Ann'));
    await tester.pumpAndSettle();
    await tester.tap(button('Block'));
    await tester.pumpAndSettle();
    expect(backend.calls, contains('POST /blocks'));
    expect(backend.calls, isNot(contains('POST /reports')));
    expect(find.text('No matches yet'), findsOneWidget);
  });

  testWidgets('the match popup opens the chat', (tester) async {
    backend.matches.clear();
    backend.messages.clear();
    backend.mutual.add('a');
    await start(tester);
    await press(tester, 'Like Ann');
    await tester.tap(find.text('Send a message'));
    await tester.pumpAndSettle();
    expect(find.text('Say hi to start the conversation.'), findsOneWidget);
  });
}

Future<void> pumpWithPicker(WidgetTester tester) async {
  await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    chatPicker: (ImageSource source, int room) async => [
      ChatPhoto(
        url: '',
        width: 4,
        height: 3,
        bytes: Uint8List.fromList([0xff, 0xd8, 0xff]),
      ),
    ],
  );
  await logIn(tester);
  await go(tester, Routes.chat('m-a'));
}
