import '../models/mood.dart';

// Facebook has no public thumbnail (null). hq720 is 16:9; hqdefault is 4:3 with black bars.
String? thumbnailUrl(PostVideo video) => switch (video) {
  YouTubeVideo(:final videoId) =>
    'https://img.youtube.com/vi/${Uri.encodeComponent(videoId)}/hq720.jpg',
  FacebookVideo() => null,
};

// For a video without an hq720 picture: the 16:9 medium one every video has.
String? thumbnailFallbackUrl(PostVideo video) => switch (video) {
  YouTubeVideo(:final videoId) =>
    'https://img.youtube.com/vi/${Uri.encodeComponent(videoId)}/mqdefault.jpg',
  FacebookVideo() => null,
};

String videoCredit(PostVideo video) => switch (video) {
  YouTubeVideo() => 'Video: YouTube',
  FacebookVideo(:final source?) when source.isNotEmpty =>
    'Video: $source on Facebook',
  FacebookVideo() => 'Video: Facebook',
};

// The public page, opened outside the app.
String watchUrl(PostVideo video) => switch (video) {
  YouTubeVideo(:final videoId) =>
    'https://www.youtube.com/watch?v=${Uri.encodeQueryComponent(videoId)}',
  FacebookVideo(:final href) => href,
};
