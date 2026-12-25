import '../logic/gifs_klipy.dart';
import '../logic/tiers.dart';
import 'message.dart';
import 'panda.dart';

// The id the api gives the user as the author of their own posts and comments.
const ownId = 'me';

// Null when absent; throws on the wrong type.
T? _optional<T>(Map<Object?, Object?> json, String key) {
  final value = json[key];
  if (value == null || value is T) return value as T?;
  throw FormatException('Invalid $key');
}

sealed class PostVideo {
  const PostVideo();

  factory PostVideo.fromJson(Object? json) => switch (json) {
    {'provider': 'youtube', 'videoId': final String id} => YouTubeVideo(id),
    {'provider': 'facebook', 'href': final String href} => FacebookVideo(
      href,
      source: _optional<String>(json as Map, 'source'),
    ),
    _ => throw const FormatException('Invalid video'),
  };
}

class YouTubeVideo extends PostVideo {
  const YouTubeVideo(this.videoId);

  final String videoId;
}

class FacebookVideo extends PostVideo {
  const FacebookVideo(this.href, {this.source});

  // The public page of the video.
  final String href;
  // The page that posted it, for the credit.
  final String? source;
}

sealed class PostMedia {
  const PostMedia();

  factory PostMedia.fromJson(Object? json) => switch (json) {
    {'kind': 'photo', 'photo': final Object photo} => PhotoMedia(
      Photo.fromJson(photo),
    ),
    {'kind': 'video', 'video': final Object video} => VideoMedia(
      PostVideo.fromJson(video),
    ),
    _ => throw const FormatException('Invalid media'),
  };
}

class PhotoMedia extends PostMedia {
  const PhotoMedia(this.photo);

  // A locked photo comes without its links.
  final Photo photo;
}

class VideoMedia extends PostMedia {
  const VideoMedia(this.video);

  final PostVideo video;
}

class MoodPost {
  const MoodPost({
    required this.id,
    required this.pandaId,
    required this.caption,
    required this.media,
    required this.postedAt,
    required this.likeCount,
    required this.likedByMe,
    required this.commentCount,
    required this.locked,
    this.requiredTier,
    this.coinPrice,
    this.panda,
  });

  factory MoodPost.fromJson(Object? json) {
    if (json case {
      'id': final String id,
      'pandaId': final String pandaId,
      'caption': final String caption,
      'media': final Object media,
      'postedAt': final String postedAt,
      'likeCount': final num likeCount,
      'likedByMe': final bool likedByMe,
      'commentCount': final num commentCount,
      'locked': final bool locked,
    }) {
      final map = json as Map;
      final tierName = _optional<String>(map, 'requiredTier');
      final tier = TierId.values.asNameMap()[tierName];
      if (tierName != null && (tier == null || tier == TierId.free)) {
        throw const FormatException('Invalid tier');
      }
      return MoodPost(
        id: id,
        pandaId: pandaId,
        caption: caption,
        media: PostMedia.fromJson(media),
        postedAt: DateTime.parse(postedAt),
        likeCount: likeCount.toInt(),
        likedByMe: likedByMe,
        commentCount: commentCount.toInt(),
        locked: locked,
        requiredTier: tier,
        coinPrice: _optional<num>(map, 'coinPrice')?.toInt(),
        panda: map['panda'] == null ? null : Panda.fromJson(map['panda']),
      );
    }
    throw const FormatException('Invalid post');
  }

  final String id;
  // A panda's id, or "me".
  final String pandaId;
  final String caption;
  final PostMedia media;
  final DateTime postedAt;
  final int likeCount;
  final bool likedByMe;
  final int commentCount;
  // Computed by the server for this user.
  final bool locked;
  // Free to view when neither is set; either one is enough to unlock.
  final TierId? requiredTier;
  final int? coinPrice;
  // The creator, as sent along; the panda store keeps it.
  final Panda? panda;

  bool get mine => pandaId == ownId;

  MoodPost copyWith({int? likeCount, bool? likedByMe, int? commentCount}) =>
      MoodPost(
        id: id,
        pandaId: pandaId,
        caption: caption,
        media: media,
        postedAt: postedAt,
        likeCount: likeCount ?? this.likeCount,
        likedByMe: likedByMe ?? this.likedByMe,
        commentCount: commentCount ?? this.commentCount,
        locked: locked,
        requiredTier: requiredTier,
        coinPrice: coinPrice,
        panda: panda,
      );

  MoodPost liked(bool on) => on == likedByMe
      ? this
      : copyWith(likedByMe: on, likeCount: likeCount + (on ? 1 : -1));
}

class MoodComment {
  const MoodComment({
    required this.id,
    required this.postId,
    required this.authorId,
    required this.text,
    required this.createdAt,
    this.gif,
    this.gift,
    this.parentId,
    this.replyToAuthorId,
    this.likeCount = 0,
    this.likedByMe = false,
    this.author,
  });

  factory MoodComment.fromJson(Object? json) {
    if (json case {
      'id': final String id,
      'postId': final String postId,
      'authorId': final String authorId,
      'text': final String text,
      'createdAt': final String createdAt,
      'likeCount': final num likeCount,
      'likedByMe': final bool likedByMe,
    }) {
      final map = json as Map;
      return MoodComment(
        id: id,
        postId: postId,
        authorId: authorId,
        text: text,
        createdAt: DateTime.parse(createdAt),
        gif: map['gif'] == null ? null : SentGif.fromJson(map['gif']),
        gift: map['gift'] == null ? null : Gift.fromJson(map['gift']),
        parentId: _optional<String>(map, 'parentId'),
        replyToAuthorId: _optional<String>(map, 'replyToAuthorId'),
        likeCount: likeCount.toInt(),
        likedByMe: likedByMe,
        author: map['author'] == null ? null : Panda.fromJson(map['author']),
      );
    }
    throw const FormatException('Invalid comment');
  }

  static const localPrefix = 'local-';

  final String id;
  final String postId;
  // "me" or the panda's id.
  final String authorId;
  // May be empty with a GIF or a gift.
  final String text;
  final DateTime createdAt;
  final SentGif? gif;
  final Gift? gift;
  // Set on replies (one level deep): the top-level comment they sit under.
  final String? parentId;
  // Who wrote what the user tapped Reply on.
  final String? replyToAuthorId;
  final int likeCount;
  final bool likedByMe;
  final Panda? author;

  bool get mine => authorId == ownId;

  // Still being sent: no id on the server yet, so it can be neither liked nor replied to.
  bool get local => id.startsWith(localPrefix);

  MoodComment liked(bool on) => on == likedByMe
      ? this
      : MoodComment(
          id: id,
          postId: postId,
          authorId: authorId,
          text: text,
          createdAt: createdAt,
          gif: gif,
          gift: gift,
          parentId: parentId,
          replyToAuthorId: replyToAuthorId,
          likeCount: likeCount + (on ? 1 : -1),
          likedByMe: on,
          author: author,
        );
}

typedef EarningsPost = ({
  String postId,
  String caption,
  String? photoUrl,
  int coinPrice,
  int unlocks,
  int coins,
});

// GET /me/earnings.
class CreatorEarnings {
  const CreatorEarnings({
    required this.sharePercent,
    required this.totalCoins,
    required this.posts,
  });

  factory CreatorEarnings.fromJson(Object? json) {
    if (json case {
      'sharePercent': final num share,
      'totalCoins': final num total,
      'posts': final List<dynamic> posts,
    }) {
      return CreatorEarnings(
        sharePercent: share.toInt(),
        totalCoins: total.toInt(),
        posts: [
          for (final post in posts)
            switch (post) {
              {
                'postId': final String id,
                'caption': final String caption,
                'coinPrice': final num price,
                'unlocks': final num unlocks,
                'coins': final num coins,
              } =>
                (
                  postId: id,
                  caption: caption,
                  photoUrl: _optional<String>(post, 'photoUrl'),
                  coinPrice: price.toInt(),
                  unlocks: unlocks.toInt(),
                  coins: coins.toInt(),
                ),
              _ => throw const FormatException('Invalid earnings post'),
            },
        ],
      );
    }
    throw const FormatException('Invalid earnings');
  }

  final int sharePercent;
  final int totalCoins;
  final List<EarningsPost> posts;
}
