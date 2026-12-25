import '../models/message.dart';

// The server's messages added to the thread, oldest first, with this device's unsent ones kept at the
// end. Unsent ones are known only by their id: the server echoes no clientId, and content can repeat.
// A retry with the same clientId returns the stored copy, which then replaces the bubble.
// `freshPhotos` takes the new photo URLs, for a full load: signed URLs expire.
List<Message> mergeMessages(
  List<Message> thread,
  List<Message> incoming, {
  bool freshPhotos = false,
}) {
  final sent = {
    for (final m in thread)
      if (m.status == MessageStatus.sent) m.id: m,
  };
  for (final message in incoming) {
    final known = sent[message.id];
    sent[message.id] = known == null
        ? message
        : known.copyWith(
            read: known.read || message.read,
            photos: freshPhotos ? message.photos : null,
          );
  }
  return [
    ...sent.values.toList()..sort((a, b) => a.sentAt.compareTo(b.sentAt)),
    ...thread.where((m) => m.status != MessageStatus.sent),
  ];
}

// The `since` of the next poll: the newest stored message, or just before the oldest one of mine
// still unread, so its read receipt comes through. Null reads the whole chat.
DateTime? pollSince(List<Message> thread) {
  DateTime? last;
  for (final message in thread) {
    if (message.status != MessageStatus.sent) continue;
    if (message.mine && !message.read) break;
    last = message.sentAt;
  }
  return last;
}
