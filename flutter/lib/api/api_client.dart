import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import '../logic/gifs_klipy.dart';
import '../logic/payments.dart';
import '../logic/shop.dart';
import '../logic/tiers.dart';
import '../models/match.dart';
import '../models/message.dart';
import '../models/mood.dart';
import '../models/notification.dart';
import '../models/panda.dart';
import '../models/payment.dart';
import '../models/preferences.dart';
import '../models/settings.dart';
import '../models/subscription.dart';
import '../models/user.dart';
import '../models/wallet.dart';
import 'api_error.dart';

const _unreachable = 'Could not reach the backend. Check your connection.';
const _failed = 'The backend request failed.';

typedef Block = ({String pandaId, Panda? panda});
typedef LikesReceived = ({int count, List<Panda> pandas});

// The server sends [] for none; null is read the same.
List<T> _list<T>(Object? body, T Function(Object?) read) => switch (body) {
  null => <T>[],
  List() => [for (final item in body) read(item)],
  _ => throw const FormatException('Not a list'),
};

String _segment(String value) => Uri.encodeComponent(value);

const _limitCodes = {'limit_reached', 'upgrade_required'};

// The IANA name, so the server counts the daily limits from the user's midnight.
Future<String> _deviceTimeZone() async {
  try {
    final zone = await FlutterTimezone.getLocalTimezone().timeout(
      const Duration(seconds: 2),
    );
    return zone.identifier.isEmpty ? 'UTC' : zone.identifier;
  } catch (_) {
    return 'UTC';
  }
}

// Told by the bytes, not the file name: a resized HEIC keeps its old name.
String? _imageType(Uint8List bytes) {
  bool at(int offset, List<int> magic) =>
      bytes.length >= offset + magic.length &&
      Iterable<int>.generate(magic.length)
          .every((i) => bytes[offset + i] == magic[i]);
  if (at(0, const [0xff, 0xd8, 0xff])) return 'jpeg';
  if (at(0, const [0x89, 0x50, 0x4e, 0x47])) return 'png';
  if (at(0, 'RIFF'.codeUnits) && at(8, 'WEBP'.codeUnits)) return 'webp';
  return null;
}

// The only way the app reaches the Go backend. Every call takes the Auth0 access token.
class ApiClient {
  ApiClient({
    http.Client? client,
    String baseUrl = apiUrl,
    this.timeout = const Duration(seconds: 15),
    this.uploadTimeout = const Duration(seconds: 60),
    this._timeZone = _deviceTimeZone,
  }) : _client = client ?? http.Client(),
       baseUrl = baseUrl.trim().replaceAll(RegExp(r'/+$'), '');

  final http.Client _client;
  final String baseUrl;
  // A request that never answers must not leave the app on a spinner.
  final Duration timeout;
  final Duration uploadTimeout;
  final Future<String> Function() _timeZone;

  bool get configured => baseUrl.isNotEmpty;

  Future<Object?> getJson(String path, String? accessToken) =>
      _send('GET', path, accessToken);

  Future<Object?> _send(
    String method,
    String path,
    String? accessToken, {
    Object? json,
    http.MultipartFile? file,
    // Sent beside the file.
    Map<String, String> fields = const {},
    Duration? limit,
  }) async {
    if (!configured) {
      throw const ApiError('The backend URL is not configured.', status: 503);
    }
    if (accessToken == null || accessToken.isEmpty) {
      throw const ApiError('You are not logged in.', status: 401);
    }

    final url = Uri.parse('$baseUrl$path');
    final http.BaseRequest request;
    if (file != null) {
      request = http.MultipartRequest(method, url)
        ..files.add(file)
        ..fields.addAll(fields);
    } else {
      final plain = http.Request(method, url);
      if (json != null) {
        plain.headers['Content-Type'] = 'application/json';
        plain.bodyBytes = utf8.encode(jsonEncode(json));
      }
      request = plain;
    }
    request.headers['Authorization'] = 'Bearer $accessToken';
    request.headers['X-Timezone'] = await _timeZone();

    final http.Response response;
    try {
      response = await _client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(limit ?? (file == null ? timeout : uploadTimeout));
    } catch (_) {
      throw const ApiError(_unreachable, status: 503);
    }

    final status = response.statusCode;
    final ok = status >= 200 && status < 300;
    if (status == 204) return null;
    final Object? body;
    try {
      body = jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw ApiError(
        ok ? 'The backend returned an invalid response.' : _failed,
        status: status,
      );
    }
    if (ok) return body;

    final map = body is Map ? body : const {};
    final error = map['error'];
    final code = map['code'];
    final perk = Perk.values.asNameMap()[map['perk']];
    final limited = _limitCodes.contains(code) && perk != null;
    throw ApiError(
      error is String ? error : _failed,
      status: status,
      code: limited ? code as String : null,
      perk: limited ? perk : null,
    );
  }

  // Turns a body of the wrong shape into an ApiError.
  T _parse<T>(Object? body, T Function(Object?) read, String what) {
    try {
      return read(body);
    } on FormatException {
      throw ApiError('The backend returned $what.', status: 502);
    }
  }

  Future<User> getMe(String accessToken, String expectedUserId) async {
    final user = _parse(
      await getJson('/api/v1/me', accessToken),
      User.fromJson,
      'an invalid account',
    );
    if (user.id != expectedUserId) {
      throw const ApiError(
        'The backend returned an invalid account.',
        status: 502,
      );
    }
    return user;
  }

  Future<User> updateProfile(UserProfile profile, String accessToken) async =>
      _parse(
        await _send(
          'PUT',
          '/api/v1/me/profile',
          accessToken,
          json: profile.toJson(),
        ),
        User.fromJson,
        'an invalid profile',
      );

  // The backend changes it in Auth0 too and has it verified again.
  Future<User> updateEmail(String email, String accessToken) async => _parse(
    await _send('PUT', '/api/v1/me/email', accessToken, json: {'email': email}),
    User.fromJson,
    'an invalid account',
  );

  // Removes the account from Auth0, the database and photo storage, so it may take a while.
  Future<void> deleteAccount(String accessToken) =>
      _send('DELETE', '/api/v1/me', accessToken, limit: uploadTimeout);

  // All fields go both ways; with `values` it saves.
  Future<Map<K, bool>> _toggles<K extends Enum>(
    String path,
    List<K> keys,
    String accessToken,
    Map<K, bool>? values,
  ) async => _parse(
    await _send(
      values == null ? 'GET' : 'PUT',
      path,
      accessToken,
      json: values == null
          ? null
          : {for (final key in keys) key.name: values[key]},
    ),
    (body) => {
      for (final key in keys)
        key: switch (body is Map ? body[key.name] : null) {
          final bool value => value,
          _ => throw const FormatException('Invalid setting'),
        },
    },
    'invalid settings',
  );

  Future<Map<PrivacyKey, bool>> getPrivacy(String accessToken) =>
      _toggles('/api/v1/me/privacy', PrivacyKey.values, accessToken, null);

  Future<void> updatePrivacy(
    Map<PrivacyKey, bool> values,
    String accessToken,
  ) => _toggles('/api/v1/me/privacy', PrivacyKey.values, accessToken, values);

  Future<Map<NotificationKey, bool>> getNotificationSettings(
    String accessToken,
  ) => _toggles(
    '/api/v1/me/notification-settings',
    NotificationKey.values,
    accessToken,
    null,
  );

  // Events after the one with id `after`, oldest first.
  Future<List<AppNotification>> getNotifications(
    String accessToken, {
    String? after,
  }) async => _parse(
    await getJson(
      '/api/v1/me/notifications'
      '${after == null ? '' : '?after=${_segment(after)}'}',
      accessToken,
    ),
    (body) => _list(body, AppNotification.fromJson),
    'invalid notifications',
  );

  Future<void> updateNotificationSettings(
    Map<NotificationKey, bool> values,
    String accessToken,
  ) => _toggles(
    '/api/v1/me/notification-settings',
    NotificationKey.values,
    accessToken,
    values,
  );

  http.MultipartFile _photoFile(Uint8List bytes, String name) {
    final type = _imageType(bytes);
    if (type == null) {
      throw const ApiError('Use a JPEG, PNG or WebP photo.', status: 400);
    }
    return http.MultipartFile.fromBytes(
      'photo',
      bytes,
      filename: '$name.${type == 'jpeg' ? 'jpg' : type}',
      contentType: http.MediaType('image', type),
    );
  }

  Future<Photo> uploadPhoto(Uint8List bytes, String accessToken) async =>
      _parse(
        await _send(
          'POST',
          '/api/v1/me/photos',
          accessToken,
          file: _photoFile(bytes, 'profile-photo'),
        ),
        Photo.userFromJson,
        'an invalid photo',
      );

  Future<void> deletePhoto(String photoId, String accessToken) => _send(
    'DELETE',
    '/api/v1/me/photos/${Uri.encodeComponent(photoId)}',
    accessToken,
  );

  Future<DiscoveryPreferences> getPreferences(String accessToken) async =>
      _parse(
        await getJson('/api/v1/me/preferences', accessToken),
        DiscoveryPreferences.fromJson,
        'invalid preferences',
      );

  Future<void> updatePreferences(
    DiscoveryPreferences preferences,
    String accessToken,
  ) async => _parse(
    await _send(
      'PUT',
      '/api/v1/me/preferences',
      accessToken,
      json: preferences.toJson(),
    ),
    DiscoveryPreferences.fromJson,
    'invalid preferences',
  );

  Future<Subscription> getSubscription(String accessToken) async =>
      _subscription(await getJson('/api/v1/me/subscription', accessToken));

  Future<Wallet> getWallet(String accessToken) async =>
      _wallet(await getJson('/api/v1/me/wallet', accessToken));

  Subscription _subscription(Object? body) =>
      _parse(body, Subscription.fromJson, 'an invalid subscription');

  Wallet _wallet(Object? body) =>
      _parse(body, Wallet.fromJson, 'an invalid wallet');

  // Back to Free at once.
  Future<Subscription> cancelSubscription(String accessToken) async =>
      _subscription(
        await _send('DELETE', '/api/v1/me/subscription', accessToken),
      );

  Future<Subscription> startBoost(String accessToken) async =>
      _subscription(await _send('POST', '/api/v1/me/boost', accessToken));

  Future<Wallet> claimDailyBamboo(String accessToken) async =>
      _wallet(await _send('POST', '/api/v1/me/wallet/daily', accessToken));

  // A dropped connection may hide a spend that went through, so it is sent once more with the
  // same clientId: the server answers a repeat with the current state instead of charging again.
  Future<Object?> _spend(
    String path,
    String clientId,
    String accessToken, [
    Map<String, Object?> body = const {},
  ]) async {
    final json = {...body, 'clientId': clientId};
    return _twice(() => _send('POST', path, accessToken, json: json));
  }

  // Only for calls the server answers the same way twice.
  Future<Object?> _twice(Future<Object?> Function() send) async {
    try {
      return await send();
    } on ApiError catch (error) {
      if (error.message != _unreachable) rethrow;
      return send();
    }
  }

  Future<Wallet> buyItem(
    ShopItem item,
    String clientId,
    String accessToken,
  ) async => _wallet(
    await _spend('/api/v1/me/wallet/purchases', clientId, accessToken, {
      'itemId': item.name,
    }),
  );

  Future<Wallet> exchange(
    ExchangeItem item,
    String clientId,
    String accessToken,
  ) async => _wallet(
    await _spend('/api/v1/me/wallet/exchange', clientId, accessToken, {
      'itemId': item.name,
    }),
  );

  Future<Subscription> lightLantern(
    String clientId,
    String accessToken,
  ) async => _subscription(
    await _spend('/api/v1/me/wallet/lantern', clientId, accessToken),
  );

  Future<Wallet> playFlute(String accessToken) async =>
      _wallet(await _send('POST', '/api/v1/me/wallet/flute', accessToken));

  Future<Checkout> startCheckout(Product product, String accessToken) async {
    final (key, value) = switch (product) {
      PlanProduct(:final tier) => ('tier', tier.name),
      PackProduct(:final pack) => ('pack', pack.name),
    };
    return _parse(
      await _send(
        'POST',
        '/api/v1/payments',
        accessToken,
        json: {key: value, 'redirectUrl': product.kind.returnUrl},
      ),
      checkoutFromJson,
      'an invalid payment',
    );
  }

  Future<PaymentResult> getPayment(String id, String accessToken) async =>
      _parse(
        await getJson('/api/v1/payments/${_segment(id)}', accessToken),
        paymentFromJson,
        'an invalid payment',
      );

  Future<List<Panda>> discover(String accessToken) async => _parse(
    await getJson('/api/v1/discover', accessToken),
    (body) => _list(body, Panda.fromJson),
    'invalid profiles',
  );

  String _swipePath(String pandaId, String action) =>
      '/api/v1/discover/${Uri.encodeComponent(pandaId)}/$action';

  // Null when the like is not (yet) mutual.
  Future<Match?> like(
    String pandaId,
    String accessToken, {
    bool superLike = false,
  }) async => _parse(
    await _send(
      'POST',
      _swipePath(pandaId, 'like'),
      accessToken,
      json: {'superLike': superLike},
    ),
    (body) => switch (body) {
      {'match': null} => null,
      {'match': final Object match} => Match.fromJson(match),
      _ => throw const FormatException('No match field'),
    },
    'an invalid match',
  );

  Future<void> pass(String pandaId, String accessToken) =>
      _send('POST', _swipePath(pandaId, 'pass'), accessToken);

  // Takes back a like or pass just made; counts against the daily undo limit.
  Future<void> undo(String pandaId, String accessToken) =>
      _send('POST', _swipePath(pandaId, 'undo'), accessToken);

  String _matchPath(String matchId, [String rest = '']) =>
      '/api/v1/matches/${_segment(matchId)}$rest';

  Future<List<Match>> listMatches(String accessToken) async => _parse(
    await getJson('/api/v1/matches', accessToken),
    (body) => _list(body, Match.fromJson),
    'invalid matches',
  );

  Future<void> deleteMatch(String matchId, String accessToken) =>
      _send('DELETE', _matchPath(matchId), accessToken);

  Future<List<Message>> listMessages(
    String matchId,
    String accessToken, {
    required String userId,
    DateTime? since,
  }) async {
    final query = since == null
        ? ''
        : '?since=${_segment(since.toUtc().toIso8601String())}';
    return _parse(
      await getJson(_matchPath(matchId, '/messages$query'), accessToken),
      (body) => _list(body, (item) => Message.fromJson(item, userId)),
      'invalid messages',
    );
  }

  // The same clientId returns the message already stored, so a retry is safe.
  Future<Message> sendMessage(
    String matchId,
    String accessToken, {
    required String userId,
    required String clientId,
    required String text,
    List<ChatPhoto> photos = const [],
    Gift? gift,
    SentGif? gif,
  }) async => _parse(
    await _send(
      'POST',
      _matchPath(matchId, '/messages'),
      accessToken,
      json: {
        'text': text,
        'clientId': clientId,
        if (photos.isNotEmpty)
          'photos': [for (final photo in photos) photo.toJson()],
        'gift': ?gift?.toJson(),
        'gif': ?gif?.toJson(),
      },
    ),
    (body) => Message.fromJson(body, userId),
    'an invalid message',
  );

  Future<ChatPhoto> uploadChatPhoto(
    String matchId,
    Uint8List bytes,
    String accessToken,
  ) async => _parse(
    await _send(
      'POST',
      _matchPath(matchId, '/messages/photos'),
      accessToken,
      file: _photoFile(bytes, 'chat-photo'),
    ),
    ChatPhoto.fromJson,
    'an invalid photo',
  );

  // The bot in this chat answers the latest message; the server stores the reply.
  Future<Message> requestBotReply(
    String matchId,
    String accessToken, {
    required String userId,
  }) async => _parse(
    await _send('POST', _matchPath(matchId, '/reply'), accessToken),
    (body) => Message.fromJson(body, userId),
    'an invalid reply',
  );

  Future<void> markMatchRead(String matchId, String accessToken) =>
      _send('POST', _matchPath(matchId, '/read'), accessToken);

  Future<List<Block>> listBlocks(String accessToken) async => _parse(
    await getJson('/api/v1/blocks', accessToken),
    (body) => _list(
      body,
      (item) => switch (item) {
        {'pandaId': final String pandaId, 'blockedAt': String()} => (
          pandaId: pandaId,
          panda: (item as Map)['panda'] == null
              ? null
              : Panda.fromJson(item['panda']),
        ),
        _ => throw const FormatException('Invalid block'),
      },
    ),
    'invalid blocked profiles',
  );

  // Saves the report, then blocks.
  Future<void> reportPanda(
    String pandaId,
    String reason,
    String accessToken, {
    String? details,
  }) => _send(
    'POST',
    '/api/v1/reports',
    accessToken,
    json: {'pandaId': pandaId, 'reason': reason, 'details': ?details},
  );

  // Without "See who liked you" only the count comes back.
  Future<LikesReceived> likesReceived(String accessToken) async => _parse(
    await getJson('/api/v1/me/likes-received', accessToken),
    (body) => switch (body) {
      {'count': final num count, 'pandas': final Object? pandas} => (
        count: count.toInt(),
        pandas: _list(pandas, Panda.fromJson),
      ),
      _ => throw const FormatException('Invalid likes'),
    },
    'invalid likes',
  );

  MyStatus? _status(Object? body) => _parse(
    body,
    (body) => switch (body) {
      {'status': null} => null,
      {'status': {'text': final String text, 'updatedAt': final String at}} => (
        text: text,
        updatedAt: DateTime.parse(at),
      ),
      _ => throw const FormatException('Invalid status'),
    },
    'an invalid status',
  );

  // The user's own note; null when there is none.
  Future<MyStatus?> myStatus(String accessToken) async =>
      _status(await getJson('/api/v1/me/status', accessToken));

  // The server trims; empty clears.
  Future<MyStatus?> setStatus(String text, String accessToken) async => _status(
    await _send('PUT', '/api/v1/me/status', accessToken, json: {'text': text}),
  );

  // Whether the server has a GIF key.
  Future<bool> gifsEnabled(String accessToken) async => _parse(
    await getJson('/api/v1/gifs', accessToken),
    (body) => switch (body) {
      {'enabled': final bool enabled} => enabled,
      _ => throw const FormatException('Invalid answer'),
    },
    'an invalid GIF answer',
  );

  // An empty query lists the trending GIFs.
  Future<List<Gif>> searchGifs(String query, String accessToken) async =>
      _parse(
        await getJson('/api/v1/gifs?q=${_segment(query.trim())}', accessToken),
        (body) => switch (body) {
          {'gifs': final Object? gifs} => _list(
            gifs,
            Gif.tryParse,
          ).nonNulls.toList(),
          _ => throw const FormatException('Invalid GIFs'),
        },
        'invalid GIFs',
      );

  String _postPath(String postId, [String rest = '']) =>
      '/api/v1/mood/posts/${_segment(postId)}$rest';

  MoodPost _post(Object? body) =>
      _parse(body, MoodPost.fromJson, 'an invalid post');

  // Newest first, your own posts included.
  Future<List<MoodPost>> listMoodPosts(String accessToken) async => _parse(
    await getJson('/api/v1/mood/posts', accessToken),
    (body) => _list(body, MoodPost.fromJson),
    'an invalid feed',
  );

  Future<MoodPost> createMoodPost(
    Uint8List photo,
    String accessToken, {
    required String caption,
    int? coinPrice,
    TierId? requiredTier,
  }) async => _post(
    await _send(
      'POST',
      '/api/v1/mood/posts',
      accessToken,
      file: _photoFile(photo, 'post-photo'),
      fields: {
        'caption': caption.trim(),
        if (coinPrice != null) 'coinPrice': '$coinPrice',
        'requiredTier': ?requiredTier?.name,
      },
    ),
  );

  // Only your own posts; the comments go with it.
  Future<void> deleteMoodPost(String postId, String accessToken) =>
      _send('DELETE', _postPath(postId), accessToken);

  Future<MoodPost> setMoodPostLiked(
    String postId,
    bool liked,
    String accessToken,
  ) async => _post(
    await _send(
      'PUT',
      _postPath(postId, '/like'),
      accessToken,
      json: {'liked': liked},
    ),
  );

  // Pays the coin price; a second unlock is free, so a lost answer is asked for again.
  Future<Wallet> unlockMoodPost(String postId, String accessToken) async =>
      _wallet(
        await _twice(
          () => _send('POST', _postPath(postId, '/unlock'), accessToken),
        ),
      );

  Future<List<MoodComment>> listMoodComments(
    String postId,
    String accessToken,
  ) async => _parse(
    await getJson(_postPath(postId, '/comments'), accessToken),
    (body) => _list(body, MoodComment.fromJson),
    'invalid comments',
  );

  // The same clientId never posts, or charges a gift, twice.
  Future<MoodComment> addMoodComment(
    String postId,
    String accessToken, {
    required String clientId,
    required String text,
    SentGif? gif,
    Gift? gift,
    String? replyTo,
  }) async => _parse(
    await _spend(_postPath(postId, '/comments'), clientId, accessToken, {
      'text': text,
      'gif': ?gif?.toJson(),
      'gift': ?gift?.toJson(),
      'replyTo': ?replyTo,
    }),
    MoodComment.fromJson,
    'an invalid comment',
  );

  Future<void> setMoodCommentLiked(
    String commentId,
    bool liked,
    String accessToken,
  ) => _send(
    'PUT',
    '/api/v1/mood/comments/${_segment(commentId)}/like',
    accessToken,
    json: {'liked': liked},
  );

  Future<CreatorEarnings> getEarnings(String accessToken) async => _parse(
    await getJson('/api/v1/me/earnings', accessToken),
    CreatorEarnings.fromJson,
    'invalid earnings',
  );

  // The old match and chat stay deleted.
  Future<void> unblock(String pandaId, String accessToken) =>
      _send('DELETE', '/api/v1/blocks/${_segment(pandaId)}', accessToken);

  // Also deletes any match and chat with them.
  Future<void> block(String pandaId, String accessToken) =>
      _send('POST', '/api/v1/blocks', accessToken, json: {'pandaId': pandaId});
}

final apiClientProvider = Provider<ApiClient>((ref) => ApiClient());
