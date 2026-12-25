import 'dart:math';
import 'dart:ui' show Size;

import '../models/message.dart';
import 'gifs_klipy.dart';
import 'gifts.dart';

const maxChatPhotos = 4;
// Per image, after the picker's compression.
const maxImageBytes = 1500000;
// Across one message, so a pick stays small.
const maxTotalImageBytes = 4000000;

// The picked photos that fit the message, and whether any was left out for its size.
({List<ChatPhoto> added, bool tooBig}) fitPhotos(
  List<ChatPhoto> held,
  List<ChatPhoto> picked,
) {
  var total = held.fold(0, (sum, p) => sum + (p.bytes?.length ?? 0));
  final added = <ChatPhoto>[];
  var tooBig = false;
  for (final photo in picked.take(max(0, maxChatPhotos - held.length))) {
    final size = photo.bytes?.length ?? 0;
    if (size > maxImageBytes || total + size > maxTotalImageBytes) {
      tooBig = true;
      continue;
    }
    total += size;
    added.add(photo);
  }
  return (added: added, tooBig: tooBig);
}

// What the Matches list shows for a message; the backend writes the same.
String messagePreview(String text, {int photos = 0, Gift? gift, SentGif? gif}) {
  if (gift != null) return '🎁 ${giftLabel(gift.kind)}';
  final caption = text.trim();
  if (gif != null) return caption.isEmpty ? 'GIF' : 'GIF: $caption';
  if (photos == 0) return text;
  if (caption.isNotEmpty) return '📷 $text';
  return photos == 1 ? '📷 Photo' : '📷 $photos photos';
}

// Cell sizes for a message's photos: one keeps its shape (clamped), 2 to 4 sit in two columns.
List<Size> photoGrid(List<ChatPhoto> photos, double width, {double gap = 4}) {
  if (photos.isEmpty) return const [];
  if (photos.length == 1) {
    final ChatPhoto(width: w, height: h) = photos.first;
    final ratio = w > 0 && h > 0 ? w / h : 1.0;
    return [Size(width, (width / ratio.clamp(0.75, 1.5)).roundToDouble())];
  }
  final cell = ((width - gap) / 2).floorToDouble();
  // An odd last photo spans the full width.
  return [
    for (var i = 0; i < photos.length; i++)
      Size(photos.length == 3 && i == 2 ? width : cell, cell),
  ];
}
