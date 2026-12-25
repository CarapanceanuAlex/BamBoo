import 'dart:typed_data';

import 'package:bamboo/logic/chat_photos.dart';
import 'package:bamboo/logic/emojis.dart';
import 'package:bamboo/logic/gifs_klipy.dart';
import 'package:bamboo/logic/gifts.dart';
import 'package:bamboo/logic/match_sync.dart';
import 'package:bamboo/logic/reports.dart';
import 'package:bamboo/models/message.dart';
import 'package:flutter_test/flutter_test.dart';

ChatPhoto photo(int width, int height, [int bytes = 1]) =>
    ChatPhoto(url: '', width: width, height: height, bytes: Uint8List(bytes));

Message message(
  String id, {
  MessageStatus status = MessageStatus.sent,
  String sender = Message.me,
  String? text,
  bool read = false,
  int at = 0,
}) => Message(
  id: id,
  matchId: 'm',
  sender: sender,
  text: text ?? id,
  sentAt: DateTime.utc(2026, 12, 21, 10, at),
  status: status,
  read: read,
);

List<String> ids(List<Message> thread) => [for (final m in thread) m.id];

void main() {
  group('messagePreview', () {
    test('passes plain text through', () {
      expect(messagePreview('hi'), 'hi');
    });
    test('names the photos, or shows the caption', () {
      expect(messagePreview('', photos: 1), '📷 Photo');
      expect(messagePreview('', photos: 3), '📷 3 photos');
      expect(messagePreview('look', photos: 2), '📷 look');
    });
    test('shows a gift and a GIF', () {
      expect(
        messagePreview('', gift: const Gift(kind: GiftKind.bamboo, count: 1)),
        '🎁 Bamboo',
      );
      const gif = SentGif(
        url: 'https://static.klipy.com/a.gif',
        width: 2,
        height: 1,
      );
      expect(messagePreview('', gif: gif), 'GIF');
      expect(messagePreview('ha', gif: gif), 'GIF: ha');
    });
  });

  group('photoGrid', () {
    test("keeps one photo's shape within limits", () {
      expect(photoGrid([photo(400, 400)], 200).single.height, 200);
      expect(photoGrid([photo(100, 1000)], 200).single.height, 267);
      expect(photoGrid([photo(1000, 100)], 200).single.height, 133);
      expect(photoGrid([photo(0, 0)], 200).single.height, 200);
    });
    test('uses two columns for 2 to 4', () {
      final three = photoGrid([photo(1, 1), photo(1, 1), photo(1, 1)], 204);
      expect(three.map((s) => (s.width, s.height)), [
        (100, 100),
        (100, 100),
        (204, 100),
      ]);
      expect(
        photoGrid([for (var i = 0; i < 4; i++) photo(1, 1)], 204),
        hasLength(4),
      );
      expect(photoGrid(const [], 200), isEmpty);
    });
  });

  test('fitPhotos leaves out what is too big, and never passes four', () {
    final big = fitPhotos(const [], [
      photo(1, 1, maxImageBytes + 1),
      photo(1, 1),
    ]);
    expect(big.added, hasLength(1));
    expect(big.tooBig, isTrue);
    final total = fitPhotos(
      [photo(1, 1, maxImageBytes), photo(1, 1, maxImageBytes)],
      [photo(1, 1, maxImageBytes)],
    );
    expect(total.added, isEmpty);
    expect(total.tooBig, isTrue);
    final many = fitPhotos(const [], [for (var i = 0; i < 6; i++) photo(1, 1)]);
    expect(many.added, hasLength(maxChatPhotos));
    expect(many.tooBig, isFalse);
  });

  test('gifts count in the right plural', () {
    expect(giftAmount(const Gift(kind: GiftKind.flute, count: 2)), '2 flutes');
    expect(giftAmount(const Gift(kind: GiftKind.bamboo, count: 3)), '3 bamboo');
    expect(
      giftAmount(const Gift(kind: GiftKind.lantern, count: 1)),
      '1 lantern',
    );
    expect(giftLabel(GiftKind.lantern), 'Lantern');
  });

  group('report reasons', () {
    test('keeps the impostor reason exact and alone', () {
      expect(ReportCategory.impostor.reasons, [impostorReason]);
      expect(impostorReason, 'Impostor (not a giant panda)');
    });
    test('reports nothing for not interested', () {
      expect(ReportCategory.notInterested.reasons, isEmpty);
    });
    test('ends the open lists with Other', () {
      for (final category in [
        ReportCategory.chat,
        ReportCategory.profile,
        ReportCategory.offsite,
      ]) {
        expect(category.reasons.last, 'Other');
      }
    });
  });

  group('mergeMessages', () {
    test("keeps unsent messages after the server's, without duplicates", () {
      final merged = mergeMessages(
        [
          message('s1'),
          message('sending', status: MessageStatus.sending),
          message('draft', status: MessageStatus.failed),
        ],
        [message('s1'), message('s2', sender: 'x', at: 1)],
      );
      expect(ids(merged), ['s1', 's2', 'sending', 'draft']);
    });

    test('takes read receipts and keeps the order by time', () {
      final merged = mergeMessages(
        [message('b', at: 2)],
        [message('a', sender: 'x', at: 1), message('b', at: 2, read: true)],
      );
      expect(ids(merged), ['a', 'b']);
      expect(merged.last.read, isTrue);
    });

    // The server echoes no clientId: an unsent message is only known by its id, never its content.
    test('never drops an unsent message for one that reads the same', () {
      for (final status in [MessageStatus.failed, MessageStatus.sending]) {
        final merged = mergeMessages(
          [
            message('a', status: status, text: 'hi'),
            message('b', status: status, text: 'hi'),
          ],
          [message('s1', text: 'hi')],
        );
        expect(ids(merged), ['s1', 'a', 'b']);
      }
    });

    test('polls from the newest message, or before an unread one of mine', () {
      expect(pollSince(const []), isNull);
      final read = message('a', read: true, at: 1);
      final theirs = message('b', sender: 'x', at: 2, read: true);
      expect(pollSince([read, theirs]), theirs.sentAt);
      expect(pollSince([read, message('c', at: 3), theirs]), read.sentAt);
      expect(pollSince([message('c', at: 3)]), isNull);
      expect(
        pollSince([read, message('d', status: MessageStatus.failed, at: 9)]),
        read.sentAt,
      );
    });
  });

  test('emoji stand-ins are unique and become tokens', () {
    expect(emojiStandIns.keys.toSet(), emojiNames);
    expect(emojiStandIns.values.toSet(), hasLength(emojiNames.length));
    expect(standInsToTokens('hi 😄😘'), 'hi :happy::kissy_with_love:');
    expect(spokenText('hi:happy: :nope:'), 'hi happy emoji :nope:');
    // Emojis joined from several code points stay whole.
    for (final joined in ['😮\u200d💨', '😵\u200d💫', '🙂\u200d↔️']) {
      expect(standInsToTokens('a$joined😮'), 'a$joined:surprised:');
    }
    expect(standInsToTokens('🙂\ufe0f'), ':slight_smile:');
  });

  test('only Klipy GIFs with a size are used', () {
    Map<String, Object?> gif(String url, [int width = 2]) => {
      'id': '1',
      'previewUrl': 'https://static.klipy.com/p.gif',
      'url': url,
      'width': width,
      'height': 1,
    };
    expect(Gif.tryParse(gif('https://static.klipy.com/a.gif')), isNotNull);
    expect(Gif.tryParse(gif('https://evil.example/a.gif')), isNull);
    expect(Gif.tryParse(gif('https://static.klipy.com/a.gif', 0)), isNull);
    expect(
      () => SentGif.fromJson(gif('http://static.klipy.com/a.gif')),
      throwsFormatException,
    );
  });
}
