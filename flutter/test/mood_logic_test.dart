import 'package:bamboo/logic/mood.dart';
import 'package:bamboo/logic/mood_threads.dart';
import 'package:bamboo/logic/sheet_growth.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/logic/time.dart';
import 'package:bamboo/logic/video.dart';
import 'package:bamboo/models/mood.dart';
import 'package:bamboo/models/panda.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

MoodComment comment(String id, String at, [String? parentId]) => MoodComment(
  id: id,
  postId: 'p',
  authorId: 'x',
  text: id,
  createdAt: DateTime.parse(at),
  parentId: parentId,
);

// Newest first, as the api sends them.
final list = [
  comment('b', '2026-01-03T00:00:00Z'),
  comment('r2', '2026-01-03T01:00:00Z', 'a'),
  comment('r1', '2026-01-02T01:00:00Z', 'a'),
  comment('a', '2026-01-02T00:00:00Z'),
  comment('orphan', '2026-01-01T00:00:00Z', 'gone'),
];

List<String> ids(List<ThreadRow> rows) => [
  for (final row in rows)
    switch (row) {
      ToggleThreadRow() => 'toggle',
      CommentThreadRow(:final comment) => comment.id,
    },
];

void main() {
  test('the paywall fields are only sent when paywalled', () {
    expect(paywallFields(paywalled: false, coinPrice: 15), (
      coinPrice: null,
      requiredTier: null,
    ));
    expect(paywallFields(paywalled: true, coinPrice: 30), (
      coinPrice: 30,
      requiredTier: null,
    ));
    expect(paywallFields(paywalled: true, requiredTier: TierId.premium), (
      coinPrice: null,
      requiredTier: TierId.premium,
    ));
  });

  test('own posts label their paywall', () {
    expect(paywallLabel(), isNull);
    expect(paywallLabel(coinPrice: 15), 'Paywalled · 15 coins');
    expect(paywallLabel(requiredTier: TierId.plus), 'Paywalled · Bamboo+');
    expect(
      paywallLabel(requiredTier: TierId.premium, coinPrice: 30),
      'Paywalled · Bamboo Premium or 30 coins',
    );
  });

  test('threads keep the top-level order, replies oldest first', () {
    final threads = buildThreads(list);
    expect([for (final t in threads) t.comment.id], ['b', 'a']);
    expect([for (final r in threads[1].replies) r.id], ['r1', 'r2']);
    expect(ids(threadRows(threads, {})), ['b', 'a', 'toggle']);
    expect(ids(threadRows(threads, {'a'})), ['b', 'a', 'toggle', 'r1', 'r2']);
    expect(threadParentId(list[3]), 'a');
    expect(threadParentId(list[2]), 'a');
  });

  test('labels and names read naturally', () {
    expect(toggleLabel(1, false), 'View 1 reply');
    expect(toggleLabel(3, false), 'View 3 replies');
    expect(toggleLabel(3, true), 'Hide replies');
    final pandas = {'p1': Panda.fromJson(pandaBody('p1', 'Mei'))};
    expect(authorName('me', pandas), 'you');
    expect(authorName('me', pandas, capital: true), 'You');
    expect(authorName('p1', pandas), 'Mei');
    expect(authorName('nobody', pandas), 'someone');
    final now = DateTime(2026, 1, 1, 12);
    expect(timeAgoLabel(now, now), 'Just now');
    expect(timeAgoLabel(now.subtract(const Duration(hours: 2)), now), '2h ago');
  });

  test('the sheet is 92% high, under the status bar, at least its base', () {
    expect(expandedHeight(1000, 20, 620), 920);
    expect(expandedHeight(1000, 120, 620), 872);
    expect(expandedHeight(500, 0, 480), 480);
  });

  test('scrolling grows the sheet before the list moves', () {
    expect(growOnScroll(0, 100, 300), (extra: 100.0, leftover: 0.0));
    expect(growOnScroll(250, 100, 300), (extra: 300.0, leftover: 50.0));
    expect(growOnScroll(100, -20, 300), (extra: 100.0, leftover: 0.0));
    expect(growOnScroll(300, 40, 300), (extra: 300.0, leftover: 40.0));
  });

  test('a drag grows, shrinks, then pulls', () {
    expect(followDrag(0, -100, 300), (extra: 100.0, pull: 0.0));
    expect(followDrag(0, -500, 300), (extra: 300.0, pull: 0.0));
    expect(followDrag(300, 100, 300), (extra: 200.0, pull: 0.0));
    expect(followDrag(300, 350, 300), (extra: 0.0, pull: 50.0));
  });

  test('a released drag snaps or closes', () {
    String settle(double start, double move, [double speed = 0]) =>
        switch (settleDrag(
          startExtra: start,
          translationY: move,
          velocityY: speed,
          base: 600,
          maxExtra: 300,
        )) {
          SettleClose() => 'close',
          SettleSnap(:final extra) => '$extra',
        };
    expect(settle(0, -200), '300.0');
    expect(settle(0, -100), '0.0');
    expect(settle(0, -30, -1500), '300.0');
    // From expanded it stops at the base height, however far or fast.
    expect(settle(300, 200), '0.0');
    expect(settle(300, 600), '0.0');
    expect(settle(300, 100, 1500), '0.0');
    expect(settle(0, 200), 'close');
    expect(settle(0, 40, 1500), 'close');
  });

  test('videos have thumbnails, credits and an https watch page', () {
    const youtube = YouTubeVideo('J1gFk8XM4i4');
    const facebook = FacebookVideo(
      'https://www.facebook.com/scmp/videos/1/',
      source: 'SCMP',
    );
    expect(
      thumbnailUrl(youtube),
      'https://img.youtube.com/vi/J1gFk8XM4i4/hq720.jpg',
    );
    expect(
      thumbnailFallbackUrl(youtube),
      'https://img.youtube.com/vi/J1gFk8XM4i4/mqdefault.jpg',
    );
    expect(thumbnailUrl(facebook), isNull);
    expect(thumbnailFallbackUrl(facebook), isNull);
    expect(videoCredit(youtube), 'Video: YouTube');
    expect(videoCredit(facebook), 'Video: SCMP on Facebook');
    expect(videoCredit(const FacebookVideo('x')), 'Video: Facebook');
    expect(watchUrl(youtube), 'https://www.youtube.com/watch?v=J1gFk8XM4i4');
    expect(watchUrl(facebook), facebook.href);
  });
}
