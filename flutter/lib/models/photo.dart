// An uploaded photo has no credit; an Unsplash one must always be shown with it.
class Photo {
  const Photo({
    required this.id,
    required this.url,
    required this.thumbUrl,
    required this.alt,
    this.author,
    this.authorUrl,
    this.unsplashUrl,
  });

  factory Photo.fromJson(Object? json) {
    if (json case {
      'id': final String id,
      'url': final String url,
      'thumbUrl': final String thumbUrl,
      'alt': final String alt,
    }) {
      final source = (json as Map)['source'];
      if (source == 'user') {
        return Photo(id: id, url: url, thumbUrl: thumbUrl, alt: alt);
      }
      if (source == null || source == 'unsplash') {
        if (json case {'author': final String author}) {
          return Photo(
            id: id,
            url: url,
            thumbUrl: thumbUrl,
            alt: alt,
            author: author,
            authorUrl: switch (json) {
              {'authorUrl': final String url} => url,
              _ => null,
            },
            unsplashUrl: switch (json) {
              {'unsplashUrl': final String url} => url,
              _ => null,
            },
          );
        }
      }
    }
    throw const FormatException('Invalid photo');
  }

  // For the user's own profile, which only ever holds uploads.
  factory Photo.userFromJson(Object? json) {
    final photo = Photo.fromJson(json);
    if (!photo.uploaded) throw const FormatException('Invalid photo');
    return photo;
  }

  final String id;
  // A file path while it is still waiting to be uploaded.
  final String url;
  final String thumbUrl;
  final String alt;
  final String? author;
  // The credit's links.
  final String? authorUrl;
  final String? unsplashUrl;

  bool get uploaded => author == null;

  Map<String, Object?> toUserJson() => {
    'id': id,
    'url': url,
    'thumbUrl': thumbUrl,
    'alt': alt,
    'source': 'user',
  };
}
