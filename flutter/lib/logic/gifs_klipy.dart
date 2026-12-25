// Klipy serves its files from this host only (https), so a GIF can't point anywhere else.
const _klipyMedia = 'https://static.klipy.com/';

bool isKlipyGif(String url, num width, num height) =>
    url.startsWith(_klipyMedia) && width > 0 && height > 0;

// What is stored and sent with a message.
class SentGif {
  const SentGif({
    required this.url,
    required this.width,
    required this.height,
    this.title,
  });

  factory SentGif.fromJson(Object? json) {
    if (json
        case {
          'url': final String url,
          'width': final num width,
          'height': final num height,
        }
        when isKlipyGif(url, width, height)) {
      final title = (json as Map)['title'];
      return SentGif(
        url: url,
        width: width,
        height: height,
        title: title is String && title.isNotEmpty ? title : null,
      );
    }
    throw const FormatException('Invalid GIF');
  }

  final String url;
  final num width;
  final num height;
  final String? title;

  Map<String, Object?> toJson() => {
    'url': url,
    'width': width,
    'height': height,
    'title': ?title,
  };
}

// A search result: the sent GIF plus the small preview the picker shows.
class Gif extends SentGif {
  const Gif({
    required this.id,
    required this.previewUrl,
    required super.url,
    required super.width,
    required super.height,
    super.title,
  });

  // Null for an item that cannot be used.
  static Gif? tryParse(Object? json) {
    if (json
        case {
          'id': final String id,
          'previewUrl': final String previewUrl,
          'url': final String url,
          'width': final num width,
          'height': final num height,
        }
        when isKlipyGif(url, width, height) &&
            previewUrl.startsWith(_klipyMedia)) {
      final title = (json as Map)['title'];
      return Gif(
        id: id,
        previewUrl: previewUrl,
        url: url,
        width: width,
        height: height,
        title: title is String && title.isNotEmpty ? title : null,
      );
    }
    return null;
  }

  final String id;
  final String previewUrl;
}
