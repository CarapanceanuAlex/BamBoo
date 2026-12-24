import 'dart:typed_data';

import '../logic/gifs_klipy.dart';

// Items one panda can send another; never coins.
enum GiftKind { bamboo, lantern, flute }

class Gift {
  const Gift({required this.kind, required this.count});

  factory Gift.fromJson(Object? json) {
    if (json case {'kind': final String kind, 'count': final num count}) {
      final known = GiftKind.values.asNameMap()[kind];
      if (known != null) return Gift(kind: known, count: count.toInt());
    }
    throw const FormatException('Invalid gift');
  }

  final GiftKind kind;
  final int count;

  Map<String, Object?> toJson() => {'kind': kind.name, 'count': count};
}

class ChatPhoto {
  const ChatPhoto({
    required this.url,
    required this.width,
    required this.height,
    this.bytes,
  });

  factory ChatPhoto.fromJson(Object? json) {
    if (json case {
      'url': final String url,
      'width': final num width,
      'height': final num height,
    }) {
      return ChatPhoto(url: url, width: width.toInt(), height: height.toInt());
    }
    throw const FormatException('Invalid photo');
  }

  // Empty while the photo has not been uploaded.
  final String url;
  final int width;
  final int height;
  // The picked file, kept for the upload and so a sent photo does not reload.
  final Uint8List? bytes;

  Map<String, Object?> toJson() => {
    'url': url,
    'width': width,
    'height': height,
  };
}

enum MessageStatus { sending, sent, failed }

class Message {
  const Message({
    required this.id,
    required this.matchId,
    required this.sender,
    required this.text,
    required this.sentAt,
    this.photos = const [],
    this.gift,
    this.gif,
    this.read = false,
    this.status = MessageStatus.sent,
    this.error,
  });

  // The signed-in user's own id reads as "me".
  factory Message.fromJson(Object? json, String userId) {
    if (json case {
      'id': final String id,
      'matchId': final String matchId,
      'sender': final String sender,
      'text': final String text,
      'sentAt': final String sentAt,
      'read': final bool read,
    }) {
      final map = json as Map;
      final photos = map['photos'];
      if (photos != null && photos is! List) {
        throw const FormatException('Invalid photos');
      }
      return Message(
        id: id,
        matchId: matchId,
        sender: sender == userId ? me : sender,
        text: text,
        sentAt: DateTime.parse(sentAt),
        photos: [
          for (final photo in (photos as List?) ?? const [])
            ChatPhoto.fromJson(photo),
        ],
        gift: map['gift'] == null ? null : Gift.fromJson(map['gift']),
        gif: map['gif'] == null ? null : SentGif.fromJson(map['gif']),
        read: read,
      );
    }
    throw const FormatException('Invalid message');
  }

  static const me = 'me';

  // The clientId until the server has stored it.
  final String id;
  final String matchId;
  final String sender;
  final String text;
  final DateTime sentAt;
  final List<ChatPhoto> photos;
  final Gift? gift;
  final SentGif? gif;
  final bool read;
  // Local only.
  final MessageStatus status;
  // Why a send failed, in words for the user.
  final String? error;

  bool get mine => sender == me;

  Message copyWith({
    bool? read,
    MessageStatus? status,
    String? error,
    List<ChatPhoto>? photos,
  }) => Message(
    id: id,
    matchId: matchId,
    sender: sender,
    text: text,
    sentAt: sentAt,
    photos: photos ?? this.photos,
    gift: gift,
    gif: gif,
    read: read ?? this.read,
    status: status ?? this.status,
    // An error only belongs to the failure that set it.
    error: status == null ? this.error : error,
  );
}
