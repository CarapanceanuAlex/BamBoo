import 'package:flutter/widgets.dart' show StringCharacters;

// Cuts to at most `max` code points, which is what the backend counts, without splitting a
// character (an emoji can be several of them).
String limitRunes(String text, int max) {
  if (text.runes.length <= max) return text;
  final kept = StringBuffer();
  var count = 0;
  for (final character in text.characters) {
    count += character.runes.length;
    if (count > max) break;
    kept.write(character);
  }
  return kept.toString();
}

// The letter that stands in for a missing photo.
String initial(String name) => name.isEmpty ? '' : name.characters.first;
