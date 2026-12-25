import 'package:flutter/widgets.dart' show StringCharacters;

// The PNGs in assets/emojis/.
const emojiNames = {
  'angry',
  'awkward',
  'awkward_smile',
  'bleh',
  'concerned_sad',
  'confused',
  'cry_laugh',
  'crying',
  'drool',
  'expressionless',
  'giga_sad',
  'happy',
  'inlove',
  'kissy',
  'kissy_with_love',
  'neutral',
  'pleading',
  'sad',
  'scared_surprised',
  'slight_smile',
  'surprised',
};

typedef TextPart = ({bool emoji, String value});

// Messages and notes store emojis as ":name:" tokens; unknown tokens stay as plain text.
List<TextPart> splitEmojiTokens(String text) {
  final parts = <TextPart>[];
  final pattern = RegExp(r':([a-z0-9_]+):', caseSensitive: false);
  var last = 0;
  var from = 0;
  while (from < text.length) {
    final match = pattern.allMatches(text, from).firstOrNull;
    if (match == null) break;
    final name = match[1]!;
    if (!emojiNames.contains(name)) {
      // Retry from the closing colon so ":p:inlove:" still finds ":inlove:".
      from = match.start + 1;
      continue;
    }
    if (match.start > last) {
      parts.add((emoji: false, value: text.substring(last, match.start)));
    }
    parts.add((emoji: true, value: name));
    last = from = match.end;
  }
  if (last < text.length) {
    parts.add((emoji: false, value: text.substring(last)));
  }
  return parts;
}

// A TextField can't show images, so the composer types each custom emoji as its closest Unicode
// emoji; standInsToTokens turns them back into ":name:" tokens on send. Keep them unique.
const emojiStandIns = {
  'angry': '😠',
  'awkward': '😬',
  'awkward_smile': '😅',
  'bleh': '😛',
  'concerned_sad': '😟',
  'confused': '😕',
  'cry_laugh': '😂',
  'crying': '😭',
  'drool': '🤤',
  'expressionless': '😑',
  'giga_sad': '😞',
  'happy': '😄',
  'inlove': '😍',
  'kissy': '😗',
  'kissy_with_love': '😘',
  'neutral': '😐',
  'pleading': '🥺',
  'sad': '🙁',
  'scared_surprised': '😱',
  'slight_smile': '🙂',
  'surprised': '😮',
};

final _standInNames = {
  for (final entry in emojiStandIns.entries) entry.value: entry.key,
};

// Per grapheme cluster, so a joined emoji (face exhaling holds one of the stand-ins) stays whole.
String standInsToTokens(String text) => text.characters.map((cluster) {
  // Some keyboards add the "show as emoji" selector.
  final name = _standInNames[cluster.replaceAll('\uFE0F', '')];
  return name == null ? cluster : ':$name:';
}).join();

// Tokens read as "name emoji", the same label the inline images carry.
String spokenText(String text) =>
    splitEmojiTokens(text)
        .map((part) => part.emoji ? ' ${part.value} emoji ' : part.value)
        .join()
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
